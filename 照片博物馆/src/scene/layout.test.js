import { describe, it, expect } from 'vitest';
import { assignWallCounts, computeFrameSlots, computeLayout } from './layout.js';

describe('computeLayout', () => {
  it('should return just a foyer for 0 photos', () => {
    const layout = computeLayout(0);
    expect(layout.rooms).toHaveLength(1);
    expect(layout.rooms[0].type).toBe('foyer');
  });

  it('should create 1 gallery room for a small number of photos', () => {
    const layout = computeLayout(5);
    expect(layout.rooms).toHaveLength(2); // foyer + 1 gallery
    expect(layout.rooms[1].type).toBe('gallery');
    expect(layout.rooms[1].photoSlots).toBe(5);
  });

  it('should create multiple gallery rooms when photos exceed capacity', () => {
    const layout = computeLayout(20);
    expect(layout.rooms.length).toBeGreaterThan(2);
    const totalSlots = layout.rooms
      .filter((r) => r.type === 'gallery')
      .reduce((sum, r) => sum + r.photoSlots, 0);
    expect(totalSlots).toBeGreaterThanOrEqual(20);
  });

  it('should connect rooms with doorways', () => {
    const layout = computeLayout(10);
    for (let i = 0; i < layout.rooms.length - 1; i++) {
      const room = layout.rooms[i];
      expect(room.doorways.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('should position rooms so they do not overlap', () => {
    const layout = computeLayout(40);
    for (let i = 0; i < layout.rooms.length; i++) {
      for (let j = i + 1; j < layout.rooms.length; j++) {
        const a = layout.rooms[i];
        const b = layout.rooms[j];
        // Check no center overlap (rooms are on a grid)
        const samePos = a.position.x === b.position.x && a.position.z === b.position.z;
        expect(samePos).toBe(false);
      }
    }
  });

  it('fits 100 photos into four galleries, keeping the full walls between five and nine photos', () => {
    const galleries = computeLayout(100).rooms.slice(1);
    expect(galleries).toHaveLength(4);
    expect(galleries.map((room) => room.photoSlots)).toEqual([25, 25, 25, 25]);
    for (const room of galleries) {
      const walls = assignWallCounts(room);
      expect(walls.reduce((sum, wall) => sum + wall.count, 0)).toBe(room.photoSlots);
      for (const wall of walls) {
        if (!wall.hasDoorway) expect(wall.count).toBeGreaterThanOrEqual(5);
        expect(wall.count).toBeLessThanOrEqual(wall.hasDoorway ? 6 : 9);
      }
    }
  });

  it('keeps every photo assigned across density changes and gallery boundaries', () => {
    for (let count = 1; count <= 250; count++) {
      const galleries = computeLayout(count).rooms.slice(1);
      let total = 0;
      for (const room of galleries) {
        for (const wall of assignWallCounts(room)) {
          expect(wall.count <= wall.limit).toBe(true);
          total += wall.count;
        }
      }
      expect(total).toBe(count);
    }
  });

  it('shrinks the frames for dense walls and keeps their bounds clear of each other and the wall edges', () => {
    expect(computeFrameSlots(9, 14, 7)[0].maxWidth).toBeLessThan(computeFrameSlots(1, 14, 7)[0].maxWidth);
    // Includes both intact walls and the narrower sections on either side of a doorway.
    for (const [width, capacity] of [[14, 9], [11, 9], [5.6, 3], [4.1, 3]]) {
      for (let count = 1; count <= capacity; count++) {
        const slots = computeFrameSlots(count, width, 7);
        for (const [index, a] of slots.entries()) {
          expect(Math.abs(a.x) + a.maxWidth / 2).toBeLessThan(width / 2);
          expect(a.y - a.maxHeight / 2).toBeGreaterThan(0);
          expect(a.y + a.maxHeight / 2).toBeLessThan(7);
          for (const b of slots.slice(index + 1)) {
            const separate = Math.abs(a.x - b.x) > (a.maxWidth + b.maxWidth) / 2 ||
              Math.abs(a.y - b.y) > (a.maxHeight + b.maxHeight) / 2;
            expect(separate).toBe(true);
          }
        }
      }
    }
  });
});
