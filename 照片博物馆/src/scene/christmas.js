import * as THREE from 'three';
import { createFrame, showFrameTexture } from './frame.js';

const TAU = 2 * Math.PI;
const TREE_TOP = 6.05;
const TREE_BASE = 0.62;
const UP = new THREE.Vector3(0, 1, 0);
const greens = [0x12332a, 0x1d4837, 0x225744, 0x33634c, 0x3a7256];

function radiusAt(y) {
  return 2.45 * Math.max(0.04, 1 - (y - TREE_BASE) / (TREE_TOP - TREE_BASE)) ** 0.82;
}

function addFoliage(scene) {
  const tiers = 22;
  const branches = 24;
  const needles = new THREE.InstancedMesh(
    new THREE.ConeGeometry(1, 1, 5),
    new THREE.MeshStandardMaterial({ roughness: 0.97, flatShading: true }),
    tiers * branches,
  );
  const temp = new THREE.Object3D();
  const axis = new THREE.Vector3();
  const color = new THREE.Color();
  const random = THREE.MathUtils.seededRandom;
  random(714);
  for (let tier = 0; tier < tiers; tier++) {
    const height = TREE_BASE + tier / tiers * (TREE_TOP - TREE_BASE);
    const reach = radiusAt(height);
    for (let branch = 0; branch < branches; branch++) {
      const angle = TAU * (branch + tier * 0.381 + (random() - 0.5) * 0.6) / branches;
      const x = Math.sin(angle);
      const z = Math.cos(angle);
      const length = reach * (0.76 + random() * 0.32);
      temp.position.set(x * (reach - length * 0.43), height + random() * 0.13, z * (reach - length * 0.43));
      axis.set(x, -0.14 - random() * 0.28, z).normalize();
      temp.quaternion.setFromUnitVectors(UP, axis);
      temp.scale.set(reach * (0.15 + random() * 0.09), length, 0.22 + random() * 0.14);
      temp.updateMatrix();
      const index = tier * branches + branch;
      needles.setMatrixAt(index, temp.matrix);
      needles.setColorAt(index, color.setHex(greens[Math.floor(random() * greens.length)]));
    }
  }
  scene.add(needles);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.25, 5.4, 9),
    new THREE.MeshStandardMaterial({ color: 0x573929, roughness: 0.98 }),
  );
  trunk.position.y = 2.7;
  scene.add(trunk);
}

function addStar(scene) {
  const shape = new THREE.Shape();
  for (let point = 0; point < 10; point++) {
    const angle = Math.PI / 2 + point * Math.PI / 5;
    const radius = point % 2 === 0 ? 0.49 : 0.22;
    const x = radius * Math.cos(angle);
    const y = radius * Math.sin(angle);
    if (point === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.095, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.034, bevelSegments: 2,
  });
  const material = new THREE.MeshStandardMaterial({
    color: 0xffca65, emissive: 0xffb436, emissiveIntensity: 0.8, metalness: 0.28, roughness: 0.26,
  });
  const star = new THREE.Mesh(geometry, material);
  star.position.y = TREE_TOP + 0.24;
  scene.add(star);
  return star;
}

function softLight() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.16, 'rgba(255,255,255,.92)');
  glow.addColorStop(0.36, 'rgba(255,255,255,.28)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function addDecorations(scene) {
  const positions = [];
  const colors = [];
  const palette = [0xffcd76, 0xffe9b8, 0xff9c56, 0xd4f4dc].map((hex) => new THREE.Color(hex));
  for (let index = 0; index < 224; index++) {
    const u = index / 224;
    const y = 0.76 + 5.15 * u;
    const radius = radiusAt(y) + 0.055;
    const angle = u * TAU * 6.1;
    positions.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    const bulb = palette[(index * 7 + Math.floor(index / 13)) % palette.length];
    colors.push(bulb.r, bulb.g, bulb.b);
  }
  positions.push(0, TREE_TOP + 0.25, 0.1);
  colors.push(1, 0.63, 0.17);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  scene.add(new THREE.Points(geom, new THREE.PointsMaterial({
    size: 0.19, map: softLight(), vertexColors: true, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending,
  })));

  const ornamentCount = 39;
  const ornaments = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 12, 9),
    new THREE.MeshStandardMaterial({ roughness: 0.31, metalness: 0.27 }),
    ornamentCount,
  );
  const temp = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < ornamentCount; i++) {
    const angle = i * 2.39996;
    const y = 0.85 + (i + 1) / (ornamentCount + 1) * 4.78;
    const radius = radiusAt(y) + 0.055;
    temp.position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
    temp.scale.setScalar(0.07 + (1 - y / TREE_TOP) * 0.071);
    temp.updateMatrix();
    ornaments.setMatrixAt(i, temp.matrix);
    ornaments.setColorAt(i, color.setHex([0xbb453c, 0xdba551, 0xc6dbd5][i % 3]));
  }
  scene.add(ornaments);
}

function hangPhotos(scene, photos) {
  if (!photos.length) return [];
  const ringCount = Math.min(photos.length, Math.max(1, Math.ceil(Math.sqrt(photos.length) * 0.71)));
  const step = 4.3 / ringCount;
  const rings = Array.from({ length: ringCount }, (_, i) => {
    const y = 1.03 + (i + 0.5) * step;
    return { y, radius: radiusAt(y) + 0.27, count: 1 };
  });
  for (let i = ringCount; i < photos.length; i++) {
    const ring = rings.reduce((best, next) => next.radius / (next.count + 1) > best.radius / (best.count + 1) ? next : best);
    ring.count++;
  }

  const frames = [];
  const hangers = [];
  for (const [layer, { y, radius, count }] of rings.entries()) {
    const offset = layer % 2 ? Math.PI / count : 0;
    const cellWidth = Math.min(1.24, TAU * radius / count * 0.70);
    const cellHeight = Math.min(1.07, step * 0.74);
    for (let i = 0; i < count; i++) {
      const photo = photos[frames.length];
      const angle = i / count * TAU + offset;
      const frame = createFrame({
        photoWidth: photo.width, photoHeight: photo.height, maxFrameWidth: 1.45, maxFrameHeight: 1.15,
        trimScale: 0.48, frameColor: 0xc18b49, backColor: 0x71583d,
      });
      const scale = Math.min(cellWidth / frame.userData.frameWidth, cellHeight / frame.userData.frameHeight);
      frame.scale.setScalar(scale);
      frame.position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
      frame.rotation.y = angle;
      frame.userData.photo = photo;
      frame.userData.normal = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
      const top = y + frame.userData.frameHeight * scale * 0.5;
      hangers.push(frame.position.x, top, frame.position.z,
        Math.sin(angle) * (radius - 0.22), top + 0.23, Math.cos(angle) * (radius - 0.22));
      scene.add(frame);
      frames.push(frame);
    }
  }
  const cords = new THREE.BufferGeometry();
  cords.setAttribute('position', new THREE.Float32BufferAttribute(hangers, 3));
  scene.add(new THREE.LineSegments(cords, new THREE.LineBasicMaterial({ color: 0xd7ac63 })));
  return frames;
}

export function createChristmasScene(photos, motion) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x081513);
  scene.fog = new THREE.FogExp2(0x081513, 0.028);
  scene.add(new THREE.HemisphereLight(0xd9f0dd, 0x486054, 2.05));

  const key = new THREE.DirectionalLight(0xffdca3, 2.18);
  key.position.set(3, 8, 5);
  const rim = new THREE.DirectionalLight(0x8ed8c4, 1.7);
  rim.position.set(-4, 5, -3);
  scene.add(key, rim);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 90),
    new THREE.MeshStandardMaterial({ color: 0x122623, roughness: 0.94 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.025;
  const stand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.63, 0.78, 0.19, 44),
    new THREE.MeshStandardMaterial({ color: 0x694734, roughness: 0.75 }),
  );
  stand.position.y = 0.07;
  scene.add(stand, floor);

  addFoliage(scene);
  addDecorations(scene);
  const star = addStar(scene);
  const frames = hangPhotos(scene, photos);

  const snowGeom = new THREE.BufferGeometry();
  const snow = new Float32Array(390);
  for (let i = 0; i < snow.length; i += 3) {
    snow[i] = (THREE.MathUtils.seededRandom() - 0.5) * 18;
    snow[i + 1] = THREE.MathUtils.seededRandom() * 10;
    snow[i + 2] = (THREE.MathUtils.seededRandom() - 0.5) * 15;
  }
  snowGeom.setAttribute('position', new THREE.BufferAttribute(snow, 3));
  scene.add(new THREE.Points(snowGeom, new THREE.PointsMaterial({
    color: 0xc3dfd3, transparent: true, opacity: 0.58, size: 0.042, depthWrite: false,
  })));

  function update(delta, camera) {
    star.rotation.y = Math.atan2(camera.position.x, camera.position.z) + 0.24;
    if (motion) {
      for (let i = 1; i < snow.length; i += 3) {
        snow[i] -= delta * (0.22 + (i % 7) * 0.024);
        if (snow[i] < 0.1) snow[i] = 9.9;
      }
      snowGeom.attributes.position.needsUpdate = true;
    }
    for (const frame of frames) {
      const normal = frame.userData.normal;
      const facing = normal.x * (camera.position.x - frame.position.x) +
        normal.z * (camera.position.z - frame.position.z);
      const map = frame.userData.photoMaterial.map;
      if (!map && facing > -0.15) showFrameTexture(frame, true);
      if (map && frames.length > 48 && facing < -2.5) showFrameTexture(frame, false);
    }
  }

  return { scene, frames, update };
}
