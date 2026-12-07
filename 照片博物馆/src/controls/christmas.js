import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createChristmasScene } from '../scene/christmas.js';

export function enterChristmasTree(canvas, photos, openPhoto) {
  const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const { scene, frames, update } = createChristmasScene(photos, motion);
  const camera = new THREE.PerspectiveCamera(41, 1, 0.08, 65);
  camera.position.set(0, 3.95, 11.55);
  const touchAction = canvas.style.touchAction;
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 3.12, 0);
  controls.minDistance = 4.5;
  controls.maxDistance = 22;
  controls.minPolarAngle = Math.PI * 0.24;
  controls.maxPolarAngle = Math.PI * 0.53;
  controls.enablePan = false;
  controls.enableDamping = motion;
  controls.autoRotate = motion;
  controls.autoRotateSpeed = 0.32;
  controls.update();

  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const cameraToFrame = new THREE.Vector3();
  const active = new Set();
  let tap;
  function isFacing(frame) {
    return cameraToFrame.subVectors(camera.position, frame.position).dot(frame.userData.normal) > 0;
  }
  function onDown(event) {
    active.add(event.pointerId);
    tap = active.size === 1 && event.button === 0
      ? { id: event.pointerId, x: event.clientX, y: event.clientY }
      : undefined;
  }
  function onMove(event) {
    if (tap?.id === event.pointerId && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 7) tap = undefined;
  }
  function onUp(event) {
    active.delete(event.pointerId);
    if (tap?.id !== event.pointerId) return;
    tap = undefined;
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      (event.clientX - rect.left) / rect.width * 2 - 1,
      1 - (event.clientY - rect.top) / rect.height * 2,
    );
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObjects(frames.filter(isFacing), true)[0];
    for (let object = hit?.object; object; object = object.parent) {
      if (object.userData.photo) {
        openPhoto(object.userData.photo.id);
        break;
      }
    }
  }
  function cancel(event) {
    active.delete(event.pointerId);
    if (tap?.id === event.pointerId) tap = undefined;
  }
  function stopRotation() {
    controls.autoRotate = false;
  }
  const events = {
    pointerdown: onDown, pointermove: onMove, pointerup: onUp, pointercancel: cancel,
  };
  for (const [type, listener] of Object.entries(events)) canvas.addEventListener(type, listener);
  controls.addEventListener('start', stopRotation);

  return {
    scene,
    camera,
    resize(width, height) {
      camera.aspect = width / height;
      // Widen the vertical field when the view is tall and let the whole tree fit.
      camera.fov = camera.aspect < 0.72 ? 53 : 41;
      camera.updateProjectionMatrix();
    },
    renderFrame(delta) {
      controls.update(delta);
      update(delta, camera);
    },
    openFacingPhoto() {
      stopRotation();
      const frame = frames.find(isFacing);
      if (frame) openPhoto(frame.userData.photo.id);
    },
    dispose() {
      controls.dispose();
      canvas.style.touchAction = touchAction;
      for (const [type, listener] of Object.entries(events)) canvas.removeEventListener(type, listener);
      const geometries = new Set();
      const materials = new Set();
      scene.traverse(({ geometry, material }) => {
        if (geometry) geometries.add(geometry);
        if (material) materials.add(material);
      });
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) {
        material.map?.dispose();
        material.dispose();
      }
    },
  };
}
