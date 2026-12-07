import * as THREE from 'three';

const FRAME_DEPTH = 0.06;
const MAT_WIDTH = 0.06;    // white mat border
const FRAME_BORDER = 0.08; // frame molding width
export const FRAME_PADDING = 2 * (MAT_WIDTH + FRAME_BORDER);
const FRAME_COLOR = 0x3e2c1a; // dark wood

/**
 * Create a photo frame mesh with a texture.
 * @param {object} opts
 * @param {number} opts.photoWidth - original photo width in pixels
 * @param {number} opts.photoHeight - original photo height in pixels
 * @param {number} opts.maxFrameWidth - max width for the frame in world units (default 4.0)
 * @param {number} opts.maxFrameHeight - max height for the frame in world units (default 3.0)
 * @returns {THREE.Group}
 */
export function createFrame({
  photoWidth, photoHeight, maxFrameWidth = 4.0, maxFrameHeight = 3.0,
  trimScale = 1, frameColor = FRAME_COLOR, backColor = 0x222222,
}) {
  const group = new THREE.Group();
  const matWidth = MAT_WIDTH * trimScale;
  const border = FRAME_BORDER * trimScale;

  // Calculate photo dimensions to fit within max bounds, preserving aspect ratio
  const aspect = photoWidth / photoHeight;
  let w, h;
  if (aspect > maxFrameWidth / maxFrameHeight) {
    w = maxFrameWidth;
    h = maxFrameWidth / aspect;
  } else {
    h = maxFrameHeight;
    w = maxFrameHeight * aspect;
  }

  // Photo plane
  const photoMat = new THREE.MeshBasicMaterial({ color: 0xefebe2, toneMapped: false });
  const photoMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), photoMat);
  photoMesh.position.z = FRAME_DEPTH / 2 + 0.001;
  group.add(photoMesh);
  group.userData.photoMaterial = photoMat;

  // White mat (slightly larger than photo)
  const matW = w + matWidth * 2;
  const matH = h + matWidth * 2;
  const matMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
  const matMesh = new THREE.Mesh(new THREE.PlaneGeometry(matW, matH), matMat);
  matMesh.position.z = FRAME_DEPTH / 2;
  group.add(matMesh);

  // Frame border (box around the mat)
  const frameW = matW + border * 2;
  const frameH = matH + border * 2;
  const frameMat = new THREE.MeshStandardMaterial({ color: frameColor });

  // Top
  const top = new THREE.Mesh(new THREE.BoxGeometry(frameW, border, FRAME_DEPTH), frameMat);
  top.position.set(0, matH / 2 + border / 2, 0);
  top.castShadow = true;
  group.add(top);

  // Bottom
  const bottom = new THREE.Mesh(new THREE.BoxGeometry(frameW, border, FRAME_DEPTH), frameMat);
  bottom.position.set(0, -(matH / 2 + border / 2), 0);
  bottom.castShadow = true;
  group.add(bottom);

  // Left
  const left = new THREE.Mesh(new THREE.BoxGeometry(border, matH, FRAME_DEPTH), frameMat);
  left.position.set(-(matW / 2 + border / 2), 0, 0);
  left.castShadow = true;
  group.add(left);

  // Right
  const right = new THREE.Mesh(new THREE.BoxGeometry(border, matH, FRAME_DEPTH), frameMat);
  right.position.set(matW / 2 + border / 2, 0, 0);
  right.castShadow = true;
  group.add(right);

  // Back panel
  const backMat = new THREE.MeshStandardMaterial({ color: backColor });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(frameW, frameH), backMat);
  back.position.z = -FRAME_DEPTH / 2;
  back.rotation.y = Math.PI;
  group.add(back);

  // Store total frame dimensions for placement calculations
  group.userData.frameWidth = frameW;
  group.userData.frameHeight = frameH;

  return group;
}

const loader = new THREE.TextureLoader();

export function showFrameTexture(frame, visible) {
  const material = frame.userData.photoMaterial;
  if (visible && !material.map) {
    const photo = frame.userData.photo;
    const url = photo.previewUrl ?? URL.createObjectURL(photo.blob);
    const release = () => { if (!photo.previewUrl) URL.revokeObjectURL(url); };
    material.map = loader.load(url, release, undefined, release);
    material.map.colorSpace = THREE.SRGBColorSpace;
    material.color.set(0xffffff);
    material.needsUpdate = true;
  } else if (!visible && material.map) {
    material.map.dispose();
    material.map = null;
    material.needsUpdate = true;
  }
}
