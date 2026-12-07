import * as THREE from 'three';
import licenseUrl from '../LICENSE?url&no-inline';
import './style.css';
import { initDB } from './storage/db.js';
import { initOverlay } from './ui/overlay.js';
import { initSharedOverlay } from './ui/shared.js';
import { buildMuseum } from './scene/museum.js';
import { showFrameTexture } from './scene/frame.js';
import { PlayerController } from './controls/player.js';
import { createCollisionChecker } from './controls/collision.js';
import { initJoystick, touchPoint } from './controls/touch.js';

const byId = (id) => document.getElementById(id);
const canvas = byId('canvas');
const museum = byId('museum');
byId('license-link').href = licenseUrl;
const tour = byId('tour');
const tourMenu = byId('tour-menu');
const joystick = byId('joystick');
const touchHint = byId('touch-hint');
const mobile = matchMedia('(pointer: coarse)');
const portrait = matchMedia('(orientation: portrait)');
const lightbox = byId('lightbox');
const image = byId('large-photo');
const lockButton = byId('lock-btn');
const hasPointerLock = typeof canvas.requestPointerLock === 'function';
const fullscreenButton = byId('fullscreen-btn');
fullscreenButton.hidden = !document.fullscreenEnabled;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const camera = new THREE.PerspectiveCamera(60, 1, 0.08, 75);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xd8d3c3);
scene.fog = new THREE.Fog(0xd8d3c3, 18, 50);
const player = new PlayerController(camera, canvas);
let renderer;
let exhibition;
let collisionCheck;
let visibleFrames = [];
let activeRoom = -1;
let photos = [];
let albumName = '';
let mode;
let stop = 0;
let imageIndex = 0;
let imageUrl;
let drag;
let visitVersion = 0;
let hintShown = false;
let hintTimeout;
let christmas;
let enteringChristmas = false;
let reopenTreeAfterUpload = false;

const rotatedStage = () => Boolean(mode && mobile.matches && portrait.matches);
const resetJoystick = initJoystick(joystick, {
  rotated: rotatedStage,
  onMove: (x, y) => player.joystick.set(x, y),
  onStart: hideTouchHint,
});

function hideTouchHint() {
  window.clearTimeout(hintTimeout);
  touchHint.hidden = true;
}

function setTourMenu(open) {
  tour.classList.toggle('menu-open', open);
  tourMenu.setAttribute('aria-expanded', String(open));
  if (open) {
    resetJoystick();
    hideTouchHint();
  }
}

function syncMobileControls() {
  byId('roam-btn').textContent = mobile.matches ? '逐幅看展' : '自由漫游';
  joystick.hidden = !mobile.matches || mode !== 'roam';
  if (!mobile.matches) hideTouchHint();
}

syncMobileControls();
mobile.addEventListener('change', syncMobileControls);
portrait.addEventListener('change', () => {
  drag = undefined;
  resetJoystick();
});
window.addEventListener('blur', resetJoystick);

try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile.matches ? 1.5 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
} catch {
  byId('stage-fallback').hidden = false;
  byId('stage-label').hidden = true;
}

function resize() {
  if (!renderer) return;
  const { clientWidth: width, clientHeight: height } = canvas;
  if (!width || !height) return;
  camera.aspect = width / height;
  camera.fov = camera.aspect < 0.8 ? 78 : 60;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
  christmas?.resize(width, height);
}
new ResizeObserver(() => {
  resize();
  if (exhibition && !mode && !christmas) preview();
}).observe(canvas);

function setCamera(position, target) {
  camera.position.copy(position);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  player.euler.setFromQuaternion(camera.quaternion);
}

function showNearbyRooms() {
  const { frames, rooms } = exhibition;
  let closest = 0;
  let distance = Infinity;
  for (const [index, room] of rooms.entries()) {
    const current = (room.position.x - camera.position.x) ** 2 + (room.position.z - camera.position.z) ** 2;
    if (current < distance) {
      closest = index;
      distance = current;
    }
  }
  if (closest === activeRoom) return;
  activeRoom = closest;
  rooms.forEach((room, index) => { room.visible = Math.abs(index - closest) <= 1; });
  visibleFrames = frames.filter((frame) => rooms[frame.userData.room].visible);
  for (const frame of frames) showFrameTexture(frame, rooms[frame.userData.room].visible);
}

function focusFrame(index, overview = false) {
  const frame = exhibition.frames[index];
  const target = frame.getWorldPosition(new THREE.Vector3());
  const direction = new THREE.Vector3(0, 0, 1).applyQuaternion(frame.quaternion);
  const frustum = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const distance = 1.24 * Math.max(frame.userData.frameWidth / camera.aspect, frame.userData.frameHeight) / frustum;
  const position = target.clone().addScaledVector(direction, THREE.MathUtils.clamp(distance, overview ? 4.8 : 2.25, 7.5));
  if (overview) position.addScaledVector(new THREE.Vector3(direction.z, 0, -direction.x), 1.1);
  setCamera(position, target);
  showNearbyRooms();
}

function preview() {
  if (exhibition.frames.length) {
    const { rooms } = exhibition;
    const wall = rooms[1].userData.overview;
    if (wall) {
      camera.fov = camera.aspect < 0.8 ? 78 : 67;
      camera.updateProjectionMatrix();
      const frustum = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const distance = Math.min(wall.roomDepth - 0.85, 1.09 * wall.width / (frustum * camera.aspect));
      setCamera(wall.target.clone().addScaledVector(wall.normal, distance), wall.target);
      showNearbyRooms();
    } else {
      focusFrame(0, true);
    }
    byId('stage-label').textContent = `${albumName} · ${rooms.length - 1} 间展厅`;
  } else {
    setCamera(new THREE.Vector3(-2.1, 2.0, 3.4), new THREE.Vector3(0, 3.15, -6.6));
    showNearbyRooms();
    byId('stage-label').textContent = '序厅 · 实时预览';
  }
}

function updateExhibition(newPhotos, theme, name) {
  photos = newPhotos;
  albumName = name;
  if (!renderer) return;
  if (exhibition) {
    scene.remove(exhibition.museumGroup);
    const materials = new Set();
    exhibition.museumGroup.traverse(({ geometry, material }) => {
      geometry?.dispose();
      if (material) materials.add(material);
    });
    for (const material of materials) {
      material.map?.dispose();
      material.dispose();
    }
  }
  exhibition = buildMuseum(photos, theme, name);
  scene.add(exhibition.museumGroup);
  collisionCheck = createCollisionChecker(exhibition.collisionMeshes);
  activeRoom = -1;
  resize();
  preview();
  if (reopenTreeAfterUpload) {
    reopenTreeAfterUpload = false;
    if (photos.length) startChristmas();
  }
}

function selectStop(index) {
  const frames = exhibition.frames;
  stop = (index + frames.length) % frames.length;
  focusFrame(stop);
  byId('tour-hint').textContent = mode === 'guided'
    ? `${stop + 1} / ${frames.length} · 拖动看四周，点击照片看大图`
    : 'WASD / 方向键移动 · 拖动转向 · Esc 返回';
}

async function preferLandscape(visit) {
  if (!mobile.matches || !portrait.matches || !document.fullscreenEnabled || !screen.orientation?.lock) return;
  try {
    await museum.requestFullscreen();
    if (visit !== visitVersion) {
      if (!mode && document.fullscreenElement === museum) await document.exitFullscreen();
      return;
    }
    await screen.orientation.lock('landscape');
  } catch {
    // Keep the CSS landscape view when the browser cannot lock its orientation.
    if (visit === visitVersion && document.fullscreenElement === museum) {
      document.exitFullscreen().catch(() => {});
    }
  }
}

function startTour(nextMode) {
  if (!exhibition?.frames.length) return;
  mode = nextMode;
  const visit = ++visitVersion;
  museum.classList.add('visiting');
  byId('overlay').hidden = true;
  byId('stage-label').hidden = true;
  tour.hidden = false;
  tour.dataset.mode = mode;
  setTourMenu(false);
  lockButton.hidden = mode !== 'roam' || !hasPointerLock;
  syncMobileControls();
  resize();
  selectStop(0);
  if (mode === 'roam') {
    setCamera(new THREE.Vector3(0, 1.6, 2), new THREE.Vector3(0, 1.6, 7));
    showNearbyRooms();
    if (mobile.matches && !hintShown) {
      touchHint.hidden = false;
      hintShown = true;
      hintTimeout = window.setTimeout(hideTouchHint, 4000);
    }
  }
  player.active = true;
  byId('exit-btn').focus({ preventScroll: true });
  preferLandscape(visit);
}

function exitTour() {
  const primaryMode = mobile.matches ? 'roam' : 'guided';
  const returnButton = mode === primaryMode ? 'start-btn' : 'roam-btn';
  visitVersion++;
  mode = undefined;
  drag = undefined;
  resetJoystick();
  hideTouchHint();
  setTourMenu(false);
  player.active = false;
  player.stopMoving();
  player.unlock();
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  tour.hidden = true;
  museum.classList.remove('visiting');
  byId('overlay').hidden = false;
  byId('stage-label').hidden = false;
  resize();
  preview();
  byId(returnButton).focus();
}

async function startChristmas() {
  if (!renderer || christmas || mode || enteringChristmas) return;
  const button = byId('tree-btn');
  enteringChristmas = true;
  button.disabled = true;
  button.textContent = '正在布置圣诞树…';
  try {
    const { enterChristmasTree } = await import('./controls/christmas.js');
    if (mode) return;
    christmas = enterChristmasTree(canvas, photos, openPhoto);
    museum.classList.add('visiting', 'tree-visit');
    byId('overlay').hidden = true;
    byId('stage-label').hidden = true;
    byId('tree-tools').hidden = false;
    byId('tree-count').textContent = `${photos.length} 张照片`;
    byId('tree-count').hidden = !photos.length;
    byId('tree-hint').textContent = mobile.matches ? '滑动旋转 · 双指缩放' : '拖动旋转 · 滚轮缩放';
    byId('tree-photo').textContent = photos.length ? '看照片' : '添加照片';
    resize();
    byId('tree-exit').focus({ preventScroll: true });
  } catch {
    byId('status').hidden = false;
    byId('status').textContent = '圣诞树暂时打不开，请重试。';
    byId('status').setAttribute('data-error', '');
  } finally {
    enteringChristmas = false;
    button.disabled = false;
    button.textContent = '圣诞照片树';
  }
}

function exitChristmas() {
  christmas.dispose();
  christmas = undefined;
  museum.classList.remove('visiting', 'tree-visit');
  byId('tree-tools').hidden = true;
  byId('overlay').hidden = false;
  byId('stage-label').hidden = false;
  resize();
  if (exhibition) preview();
  byId('tree-btn').focus();
}

byId('tree-btn').addEventListener('click', startChristmas);
byId('tree-exit').addEventListener('click', exitChristmas);
byId('file-input').addEventListener('cancel', () => { reopenTreeAfterUpload = false; });
byId('tree-photo').addEventListener('click', () => {
  if (photos.length) {
    christmas.openFacingPhoto();
  } else {
    exitChristmas();
    reopenTreeAfterUpload = true;
    byId('upload-btn').click();
  }
});

function fileAtPointer(event) {
  if (!event || player.isLocked) {
    pointer.set(0, 0);
  } else {
    const point = touchPoint(canvas, event, rotatedStage());
    pointer.set(point.x / canvas.clientWidth * 2 - 1, 1 - point.y / canvas.clientHeight * 2);
  }
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects([...visibleFrames, ...exhibition.collisionMeshes], true);
  let object = hits[0]?.object;
  while (object && !object.userData.photo) object = object.parent;
  return object?.userData.photo;
}

function displayImage(index) {
  imageIndex = (index + photos.length) % photos.length;
  const photo = photos[imageIndex];
  if (imageUrl) URL.revokeObjectURL(imageUrl);
  imageUrl = photo.originalUrl ? undefined : URL.createObjectURL(photo.original ?? photo.blob);
  image.src = photo.originalUrl ?? imageUrl;
  image.alt = photo.name;
  byId('lightbox-title').textContent = photo.name;
  byId('photo-index').textContent = `${imageIndex + 1} / ${photos.length}`;
  byId('prev-photo').disabled = photos.length === 1;
  byId('next-photo').disabled = photos.length === 1;
}

function openPhoto(id) {
  const index = photos.findIndex((photo) => photo.id === id);
  if (index === -1) return;
  resetJoystick();
  hideTouchHint();
  setTourMenu(false);
  player.active = false;
  player.stopMoving();
  player.unlock();
  displayImage(index);
  lightbox.showModal();
}

byId('close-photo').addEventListener('click', () => lightbox.close());
byId('prev-photo').addEventListener('click', () => displayImage(imageIndex - 1));
byId('next-photo').addEventListener('click', () => displayImage(imageIndex + 1));
lightbox.addEventListener('click', (event) => {
  if (event.target === lightbox) lightbox.close();
});
lightbox.addEventListener('close', () => {
  if (imageUrl) URL.revokeObjectURL(imageUrl);
  imageUrl = undefined;
  image.removeAttribute('src');
  player.active = Boolean(mode);
});
lightbox.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    displayImage(imageIndex + (event.key === 'ArrowLeft' ? -1 : 1));
  }
});

byId('exit-btn').addEventListener('click', exitTour);
tourMenu.addEventListener('click', () => setTourMenu(!tour.classList.contains('menu-open')));
byId('prev-stop').addEventListener('click', () => {
  selectStop(stop - 1);
  setTourMenu(false);
});
byId('next-stop').addEventListener('click', () => {
  selectStop(stop + 1);
  setTourMenu(false);
});
byId('open-stop').addEventListener('click', () => {
  const photo = fileAtPointer() ?? exhibition.frames[stop].userData.photo;
  openPhoto(photo.id);
});
lockButton.addEventListener('click', async () => {
  try { await player.lock(); } catch {
    byId('tour-hint').textContent = '鼠标锁定不可用，可以拖动转向。';
  }
});
document.addEventListener('pointerlockchange', () => {
  byId('reticle').hidden = !player.isLocked;
  lockButton.hidden = mode !== 'roam' || player.isLocked || !hasPointerLock;
});
document.addEventListener('pointerlockerror', () => {
  if (mode) byId('tour-hint').textContent = '鼠标锁定不可用，可以拖动转向。';
});
fullscreenButton.addEventListener('click', async () => {
  setTourMenu(false);
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await museum.requestFullscreen();
  } catch {
    byId('tour-hint').textContent = '当前窗口无法进入全屏。';
  }
});
document.addEventListener('fullscreenchange', () => {
  fullscreenButton.textContent = document.fullscreenElement ? '退出全屏' : '全屏';
});
document.addEventListener('keydown', (event) => {
  if (christmas && event.key === 'Escape' && !lightbox.open) exitChristmas();
  if (!mode || lightbox.open) return;
  if (event.key === 'Escape' && !player.isLocked && !document.fullscreenElement) exitTour();
  if (event.code === 'KeyE' && !event.repeat) byId('open-stop').click();
});

canvas.addEventListener('pointerdown', (event) => {
  if (!mode || drag || event.button !== 0) return;
  if (tour.classList.contains('menu-open')) {
    setTourMenu(false);
    return;
  }
  hideTouchHint();
  drag = { id: event.pointerId, ...touchPoint(canvas, event, rotatedStage()), travel: 0 };
  if (!player.isLocked) canvas.setPointerCapture(drag.id);
});
canvas.addEventListener('pointermove', (event) => {
  if (!drag || drag.id !== event.pointerId || player.isLocked) return;
  const point = touchPoint(canvas, event, rotatedStage());
  const x = point.x - drag.x;
  const y = point.y - drag.y;
  drag.travel += Math.hypot(x, y);
  drag.x = point.x;
  drag.y = point.y;
  if (drag.travel > 5) player.look(x, y, event.pointerType === 'touch' ? 0.004 : 0.005);
});
canvas.addEventListener('pointerup', (event) => {
  if (!drag || drag.id !== event.pointerId) return;
  const clicked = drag.travel <= 5;
  drag = undefined;
  if (clicked) {
    const photo = fileAtPointer(event);
    if (photo) openPhoto(photo.id);
  }
});
for (const eventName of ['pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(eventName, (event) => {
    if (drag?.id === event.pointerId) drag = undefined;
  });
}

if (renderer) {
  let previous = performance.now();
  renderer.setAnimationLoop((now) => {
    const elapsed = now - previous;
    if (!mode && !christmas && elapsed < 40) return;
    previous = now;
    if (christmas) {
      christmas.renderFrame(Math.min(elapsed / 1000, 0.05));
      renderer.render(christmas.scene, christmas.camera);
      return;
    }
    if (mode === 'roam') {
      player.update(Math.min(elapsed / 1000, 0.05), collisionCheck);
      showNearbyRooms();
    }
    renderer.render(scene, camera);
  });
}

const overlayOptions = {
  onChange: updateExhibition,
  onStart: (nextMode) => startTour(mobile.matches ? (nextMode === 'guided' ? 'roam' : 'guided') : nextMode),
  onPhoto: openPhoto,
  canVisit: Boolean(renderer),
};
const pageParams = new URLSearchParams(window.location.search);
const exhibitId = pageParams.get('exhibit');
const initialization = exhibitId === null
  ? initDB().then(() => initOverlay(overlayOptions))
  : initSharedOverlay(exhibitId, overlayOptions);
initialization.then(() => {
  if (pageParams.get('view') === 'christmas' && !byId('tree-btn').disabled) startChristmas();
}).catch(() => {
  byId('status').textContent = '无法打开本地照片库，请允许此网站使用浏览器存储后重试。';
  byId('status').hidden = false;
  byId('status').setAttribute('data-error', '');
});
