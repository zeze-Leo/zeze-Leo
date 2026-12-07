import * as THREE from 'three';
import licenseUrl from '../LICENSE?url&no-inline';
import './style.css';
import { initDB } from './storage/db.js';
import { initOverlay } from './ui/overlay.js';
import { buildMuseum } from './scene/museum.js';
import { showFrameTexture } from './scene/frame.js';
import { PlayerController } from './controls/player.js';
import { createCollisionChecker } from './controls/collision.js';

const byId = (id) => document.getElementById(id);
const canvas = byId('canvas');
const museum = byId('museum');
byId('license-link').href = licenseUrl;
const tour = byId('tour');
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

try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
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
}
new ResizeObserver(() => {
  resize();
  if (exhibition && !mode) preview();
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
}

function selectStop(index) {
  const frames = exhibition.frames;
  stop = (index + frames.length) % frames.length;
  focusFrame(stop);
  byId('tour-hint').textContent = mode === 'guided'
    ? `${stop + 1} / ${frames.length} · 拖动看四周，点击照片看大图`
    : 'WASD / 方向键移动 · 拖动转向 · Esc 返回';
}

function startTour(nextMode) {
  if (!exhibition?.frames.length) return;
  mode = nextMode;
  museum.classList.add('visiting');
  byId('overlay').hidden = true;
  byId('stage-label').hidden = true;
  tour.hidden = false;
  lockButton.hidden = mode !== 'roam' || !hasPointerLock;
  tour.querySelector('.touch-pad').hidden = mode !== 'roam';
  resize();
  selectStop(0);
  if (mode === 'roam') {
    setCamera(new THREE.Vector3(0, 1.6, 2), new THREE.Vector3(0, 1.6, 7));
    showNearbyRooms();
    if (matchMedia('(pointer: coarse)').matches) {
      byId('tour-hint').textContent = '方向按钮移动 · 滑动转向 · 点击照片看大图';
    }
  }
  player.active = true;
  byId('exit-btn').focus();
}

function exitTour() {
  const returnButton = mode === 'roam' ? 'roam-btn' : 'start-btn';
  mode = undefined;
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

function fileAtPointer(event) {
  if (!event || player.isLocked) {
    pointer.set(0, 0);
  } else {
    const rect = canvas.getBoundingClientRect();
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1,
      1 - (event.clientY - rect.top) / rect.height * 2);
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
  imageUrl = URL.createObjectURL(photo.original ?? photo.blob);
  image.src = imageUrl;
  image.alt = photo.name;
  byId('lightbox-title').textContent = photo.name;
  byId('photo-index').textContent = `${imageIndex + 1} / ${photos.length}`;
  byId('prev-photo').disabled = photos.length === 1;
  byId('next-photo').disabled = photos.length === 1;
}

function openPhoto(id) {
  const index = photos.findIndex((photo) => photo.id === id);
  if (index === -1) return;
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
  URL.revokeObjectURL(imageUrl);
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
byId('prev-stop').addEventListener('click', () => selectStop(stop - 1));
byId('next-stop').addEventListener('click', () => selectStop(stop + 1));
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
  if (!mode || lightbox.open) return;
  if (event.key === 'Escape' && !player.isLocked && !document.fullscreenElement) exitTour();
  if (event.code === 'KeyE' && !event.repeat) byId('open-stop').click();
});

canvas.addEventListener('pointerdown', (event) => {
  if (!mode || event.button !== 0 || !event.isPrimary) return;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, travel: 0 };
  if (!player.isLocked) canvas.setPointerCapture(drag.id);
});
canvas.addEventListener('pointermove', (event) => {
  if (!drag || drag.id !== event.pointerId || player.isLocked) return;
  const x = event.clientX - drag.x;
  const y = event.clientY - drag.y;
  drag.travel += Math.hypot(x, y);
  drag.x = event.clientX;
  drag.y = event.clientY;
  if (drag.travel > 5) player.look(x, y, 0.005);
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
canvas.addEventListener('pointercancel', () => { drag = undefined; });
for (const button of tour.querySelectorAll('[data-move]')) {
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    player.move(button.dataset.move, true);
  });
  button.addEventListener('lostpointercapture', () => player.move(button.dataset.move, false));
}

if (renderer) {
  let previous = performance.now();
  renderer.setAnimationLoop((now) => {
    const elapsed = now - previous;
    if (!mode && elapsed < 40) return;
    previous = now;
    if (mode === 'roam') {
      player.update(Math.min(elapsed / 1000, 0.05), collisionCheck);
      showNearbyRooms();
    }
    renderer.render(scene, camera);
  });
}

initDB().then(() => initOverlay({
  onChange: updateExhibition,
  onStart: startTour,
  onPhoto: openPhoto,
  canVisit: Boolean(renderer),
})).catch(() => {
  byId('status').textContent = '无法打开本地照片库，请允许此网站使用浏览器存储后重试。';
  byId('status').hidden = false;
  byId('status').setAttribute('data-error', '');
});
