const GALLERY_WIDTH = 14;
const GALLERY_DEPTH = 11;
const GALLERY_HEIGHT = 7;
const FOYER_WIDTH = 18;
const FOYER_DEPTH = 14;
const FOYER_HEIGHT = 9;
const DOORWAY_WIDTH = 2.8;
const DOORWAY_HEIGHT = 3.8;
const WALL_ORDER = ['north', 'east', 'south', 'west'];

export function frameLimitForWall(photoCount) {
  if (photoCount <= 8) return 2;
  if (photoCount <= 24) return 4;
  if (photoCount <= 59) return 5;
  if (photoCount <= 89) return 7;
  return 9;
}

function doorwayWallLimit(wallLimit) {
  return 2 * Math.ceil(wallLimit / 3);
}

export function assignWallCounts(room) {
  const walls = WALL_ORDER.map((wall) => {
    const hasDoorway = room.doorways.some((doorway) => doorway.wall === wall);
    return {
      wall,
      hasDoorway,
      limit: hasDoorway ? doorwayWallLimit(room.wallLimit) : room.wallLimit,
      count: 0,
    };
  });
  const byPriority = [...walls].sort((a, b) => Number(a.hasDoorway) - Number(b.hasDoorway));
  for (let i = 0; i < room.photoSlots; i++) {
    const next = byPriority.reduce((best, wall) =>
      (wall.count + 1) / wall.limit < (best.count + 1) / best.limit ? wall : best);
    next.count++;
  }
  return walls;
}

export function computeFrameSlots(count, width, height) {
  if (count === 0) return [];
  const rowCount = count >= 5 || (count > 1 && width / count < 2.2) ? 2 : 1;
  const columns = Math.ceil(count / rowCount);
  const stepX = (width - 0.76) / columns;
  const maxWidth = Math.min(4.28, stepX - 0.28);
  const maxHeight = rowCount === 1 ? Math.min(3.12, height * 0.45) : 1.42;
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns);
    const rowSize = Math.min(columns, count - row * columns);
    return {
      x: (index % columns - (rowSize - 1) / 2) * stepX,
      y: rowCount === 1 ? height * 0.31 : height * 0.33 + (0.5 - row) * 1.64,
      maxWidth,
      maxHeight,
    };
  });
}

/**
 * Return the opposite wall name.
 */
function oppositeWall(wall) {
  switch (wall) {
    case 'north': return 'south';
    case 'south': return 'north';
    case 'east':  return 'west';
    case 'west':  return 'east';
  }
}

/**
 * Compute the museum layout given a number of photos.
 * Returns an object with an array of room descriptors, each having
 * position, dimensions, doorways, and frame (photo slot) assignments.
 *
 * Rooms are placed in a zigzag pattern:
 *   foyer -> south -> east -> south -> west -> south -> east -> ...
 */
export function computeLayout(photoCount) {
  const rooms = [];

  // Direction sequence for zigzag placement.
  // Each entry describes how to move from the previous room to the next.
  // 'exitWall' is the wall on the previous room where the doorway is placed.
  // The entering wall on the new room is the opposite of exitWall.
  const directionSequence = [
    { dx: 0, dz: 1, exitWall: 'south' },  // move south
    { dx: 1, dz: 0, exitWall: 'east' },   // move east
    { dx: 0, dz: 1, exitWall: 'south' },  // move south
    { dx: -1, dz: 0, exitWall: 'west' },  // move west
  ];

  // Create the foyer
  const foyer = {
    type: 'foyer',
    width: FOYER_WIDTH,
    depth: FOYER_DEPTH,
    height: FOYER_HEIGHT,
    position: { x: 0, z: 0 },
    doorways: [],
    photoSlots: 0,
  };
  rooms.push(foyer);

  if (photoCount === 0) return { rooms };

  // Intermediate rooms have two door walls. The last room gains one full wall.
  const wallLimit = frameLimitForWall(photoCount);
  const splitLimit = doorwayWallLimit(wallLimit);
  const roomCapacity = 2 * (wallLimit + splitLimit);
  const galleryCount = Math.max(1, Math.ceil((photoCount - (wallLimit - splitLimit)) / roomCapacity));

  let photosRemaining = photoCount;

  // Track current position for placement
  let curX = 0;
  let curZ = 0;

  for (let i = 0; i < galleryCount; i++) {
    const prevRoom = rooms[rooms.length - 1];

    // Determine the direction from prevRoom to this new gallery
    const dir = directionSequence[i % directionSequence.length];

    // Calculate the spacing based on the previous room and new room dimensions.
    // We need to move from prevRoom center to new room center.
    // Along the movement axis, the distance is half the previous room + half the new room.
    const prevHalfW = prevRoom.width / 2;
    const prevHalfD = prevRoom.depth / 2;
    const newHalfW = GALLERY_WIDTH / 2;
    const newHalfD = GALLERY_DEPTH / 2;

    // Compute step size along x and z
    let stepX = 0;
    let stepZ = 0;
    if (dir.dx !== 0) {
      // Moving east or west: step along x by half-widths
      stepX = dir.dx * (prevHalfW + newHalfW);
    }
    if (dir.dz !== 0) {
      // Moving south (positive z): step along z by half-depths
      stepZ = dir.dz * (prevHalfD + newHalfD);
    }

    curX = prevRoom.position.x + stepX;
    curZ = prevRoom.position.z + stepZ;

    const slotsInThisRoom = i === galleryCount - 1
      ? photosRemaining
      : Math.min(roomCapacity, Math.ceil(photosRemaining / (galleryCount - i)));

    const gallery = {
      type: 'gallery',
      width: GALLERY_WIDTH,
      depth: GALLERY_DEPTH,
      height: GALLERY_HEIGHT,
      position: { x: curX, z: curZ },
      doorways: [],
      photoSlots: slotsInThisRoom,
      wallLimit,
    };

    // Create a doorway pair connecting prevRoom and this gallery.
    // The previous room gets a doorway on its exit wall.
    // The new gallery gets a doorway on the opposite (entry) wall.
    const entryWall = oppositeWall(dir.exitWall);

    // Doorway position is the center of the wall
    const prevDoorwayPos = (dir.exitWall === 'north' || dir.exitWall === 'south')
      ? prevRoom.width / 2
      : prevRoom.depth / 2;

    const newDoorwayPos = (entryWall === 'north' || entryWall === 'south')
      ? GALLERY_WIDTH / 2
      : GALLERY_DEPTH / 2;

    prevRoom.doorways.push({
      wall: dir.exitWall,
      position: prevDoorwayPos,
      width: DOORWAY_WIDTH,
      height: DOORWAY_HEIGHT,
    });

    gallery.doorways.push({
      wall: entryWall,
      position: newDoorwayPos,
      width: DOORWAY_WIDTH,
      height: DOORWAY_HEIGHT,
    });

    rooms.push(gallery);
    photosRemaining -= slotsInThisRoom;
  }

  return { rooms };
}

export {
  GALLERY_WIDTH,
  GALLERY_DEPTH,
  GALLERY_HEIGHT,
  FOYER_WIDTH,
  FOYER_DEPTH,
  FOYER_HEIGHT,
  DOORWAY_WIDTH,
  DOORWAY_HEIGHT,
};
