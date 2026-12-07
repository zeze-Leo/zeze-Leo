import * as THREE from 'three';
import { createRoom } from './room.js';
import { createFoyerLight } from './lighting.js';
import { FOYER_WIDTH, FOYER_DEPTH, FOYER_HEIGHT } from './layout.js';

/**
 * Render text to a canvas and return it as a Three.js texture.
 */
function createTextTexture(text, opts = {}) {
  const {
    fontSize = 64,
    fontFamily = 'Georgia, serif',
    color = '#f0e6d6',
    width = 1024,
    height = 256,
    textAlign = 'center',
  } = opts;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = 'transparent';
  ctx.clearRect(0, 0, width, height);
  ctx.font = `${fontSize}px ${fontFamily}`;
  ctx.fillStyle = color;
  ctx.textAlign = textAlign;
  ctx.textBaseline = 'middle';

  // Word-wrap for long text
  const lines = wrapText(ctx, text, width - 40);
  const lineHeight = fontSize * 1.3;
  const startY = height / 2 - ((lines.length - 1) * lineHeight) / 2;

  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], width / 2, startY + i * lineHeight);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    const test = current ? current + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Build the foyer scene.
 * @param {number} photoCount
 * @param {object} foyerDescriptor - from computeLayout
 * @returns {THREE.Group}
 */
export function createFoyer(photoCount, foyerDescriptor, theme, albumName) {
  const { group, wallSegments } = createRoom({
    width: FOYER_WIDTH,
    depth: FOYER_DEPTH,
    height: FOYER_HEIGHT,
    doorways: foyerDescriptor.doorways,
    theme,
  });

  // Welcome title on the north wall (back wall)
  const titleTexture = createTextTexture('Z E   L A B', {
    fontSize: 150,
    color: '#244536',
    width: 2048,
    height: 256,
  });
  const titleMat = new THREE.MeshStandardMaterial({
    map: titleTexture,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const titleMesh = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.75), titleMat);
  titleMesh.position.set(0, 3.1, -FOYER_DEPTH / 2 + 0.25);
  titleMesh.renderOrder = 1;
  group.add(titleMesh);

  // Exhibit info on a side wall
  const infoText = photoCount > 0 ? `${albumName}  /  ${photoCount} 张照片` : '照片博物馆';
  const infoTexture = createTextTexture(infoText, {
    fontSize: 40,
    width: 1024,
    height: 128,
    color: '#345244',
    fontFamily: '"Microsoft YaHei", sans-serif',
  });
  const infoMat = new THREE.MeshStandardMaterial({
    map: infoTexture,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const infoMesh = new THREE.Mesh(new THREE.PlaneGeometry(5, 0.8), infoMat);
  infoMesh.position.set(0, 2.1, -FOYER_DEPTH / 2 + 0.25);
  infoMesh.renderOrder = 1;
  group.add(infoMesh);

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(7.8, 2.6, 0.10),
    new THREE.MeshStandardMaterial({ color: 0xe7dfcd, roughness: 0.9 }),
  );
  plinth.position.set(0, 2.75, -FOYER_DEPTH / 2 + 0.161);
  group.add(plinth);

  const benchMat = new THREE.MeshStandardMaterial({ color: 0x57412d });
  const bench = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.16, 0.9), benchMat);
  bench.position.set(2.05, 0.45, -2.5);
  bench.castShadow = true;
  bench.receiveShadow = true;
  group.add(bench);
  for (const x of [0.88, 3.22]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.38, 0.75), benchMat);
    leg.position.set(x, 0.19, -2.5);
    group.add(leg);
  }

  // Foyer chandelier light
  createFoyerLight(group, FOYER_HEIGHT, theme.light);

  group.position.set(foyerDescriptor.position.x, 0, foyerDescriptor.position.z);

  return { group, collisionMeshes: [...wallSegments.map(({ mesh }) => mesh), bench] };
}
