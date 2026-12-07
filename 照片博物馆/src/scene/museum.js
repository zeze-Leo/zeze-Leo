import * as THREE from 'three';
import { assignWallCounts, computeFrameSlots, computeLayout } from './layout.js';
import { createRoom } from './room.js';
import { createFoyer } from './foyer.js';
import { createFrame, FRAME_PADDING } from './frame.js';
import { createAmbientLighting, createFrameSpotlight } from './lighting.js';

export function buildMuseum(photos, theme, albumName) {
  const layout = computeLayout(photos.length);
  const museumGroup = new THREE.Group();
  const collisionMeshes = [];
  const frames = [];
  const rooms = [];

  createAmbientLighting(museumGroup, theme.light);

  let photoIndex = 0;
  for (const roomDesc of layout.rooms) {
    if (roomDesc.type === 'foyer') {
      const foyer = createFoyer(photos.length, roomDesc, theme, albumName);
      rooms.push(foyer.group);
      museumGroup.add(foyer.group);
      collisionMeshes.push(...foyer.collisionMeshes);
      continue;
    }

    const { group, wallSegments } = createRoom({ ...roomDesc, theme });
    group.position.set(roomDesc.position.x, 0, roomDesc.position.z);

    for (const { wall, count, hasDoorway } of assignWallCounts(roomDesc)) {
      if (!count) continue;
      const sections = wallSegments.filter((section) => section.wall === wall);
      if (wall === 'south' || wall === 'west') sections.reverse();

      sections.forEach(({ mesh, segWidth }, index) => {
        const sectionCount = Math.floor(count / sections.length) + Number(index < count % sections.length);
        if (!sectionCount) return;

        const slots = computeFrameSlots(sectionCount, segWidth, roomDesc.height);
        const normal = new THREE.Vector3(0, 0, 1).applyEuler(mesh.rotation);
        const across = new THREE.Vector3(1, 0, 0).applyEuler(mesh.rotation);
        const center = mesh.position.clone().addScaledVector(normal, 0.13);
        center.y = (slots[0].y + slots[slots.length - 1].y) / 2;

        if (!hasDoorway && count > (group.userData.overview?.count ?? 2)) {
          group.userData.overview = {
            count,
            target: center.clone().add(group.position),
            normal,
            roomDepth: wall === 'north' || wall === 'south' ? roomDesc.depth : roomDesc.width,
            width: segWidth - 0.76,
          };
        }

        for (const slot of slots) {
          const photo = photos[photoIndex++];
          const frame = createFrame({
            photoWidth: photo.width,
            photoHeight: photo.height,
            maxFrameWidth: slot.maxWidth - FRAME_PADDING,
            maxFrameHeight: slot.maxHeight - FRAME_PADDING,
          });
          frame.position.copy(center).addScaledVector(across, slot.x);
          frame.position.y = slot.y;
          frame.rotation.copy(mesh.rotation);
          group.add(frame);
          frame.userData.photo = photo;
          frame.userData.room = rooms.length;
          frames.push(frame);
        }

        const spotlight = createFrameSpotlight(center, wall, roomDesc.height, theme.light, sectionCount > 1);
        group.add(spotlight, spotlight.target);
      });
    }

    const roomLight = new THREE.PointLight(theme.light, 2.2, 20, 1);
    roomLight.position.set(0, roomDesc.height - 0.3, 0);
    group.add(roomLight);

    collisionMeshes.push(...wallSegments.map(({ mesh }) => mesh));
    museumGroup.add(group);
    rooms.push(group);
  }

  museumGroup.updateMatrixWorld(true);
  return { museumGroup, collisionMeshes, frames, rooms };
}
