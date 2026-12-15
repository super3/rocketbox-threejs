import { Vector3 } from 'three';
import { hallCenter, hallWidth } from './hallway.js';

export const center = hallCenter + hallWidth / 2 + 1.2;

// The opposite row faces into the same lobby. This half-turn is its own inverse.
export const opposite = (p) => new Vector3(-0.6 - p.x, p.y, 2 * center - p.z);

// The street surrounds every cutaway. From outside, keep the ground-floor
// entrance visible until the building walls obscure the resident.
export function residentVisible(viewLevel, resident) {
  if (resident.level === 0 || resident.level === viewLevel) return true;
  if (viewLevel !== 0 || resident.level !== 1) return false;
  const p = resident.avatar.scene.position;
  const doorway = resident.back ? opposite(p) : p;
  return doorway.x >= 7.6 && Math.abs(doorway.z - center) < 2.3;
}

export function buildingPlan(seed = 42) {
  let state = seed >>> 0;
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  const names = ['Zoe', 'Owen', 'Noah', 'Ava', 'Sam', 'Ivy', 'Theo', 'Lily', 'Kai', 'Rose', 'Eli', 'Nina', 'Ben', 'Ada', 'Jay'];
  return Array.from({ length: 3 }, (_, level) => {
    const rooms = [];
    for (const back of [false, true]) {
      const layouts = [-1, 0, 1];
      for (let i = 0; i < 3; i++) {
        const unit = 100 * (level + 1) + (back ? 6 - i : i + 1);
        const offset = (i - 1) * 8.2;
        if (unit <= 103) {
          rooms.push({ unit, offset, back, layout: i - 1, name: ['Leo', 'Max', 'Mia'][i], model: i });
          continue;
        }
        const name = names.splice(Math.floor(random() * names.length), 1)[0];
        const model = ['Zoe', 'Ava', 'Ivy', 'Lily', 'Rose', 'Nina', 'Ada'].includes(name) ? 2 : Math.floor(random() * 2);
        const layout = layouts.splice(Math.floor(random() * layouts.length), 1)[0];
        const hue = random();
        const levels = Object.fromEntries(['Hunger', 'Energy', 'Bladder', 'Hygiene'].map(key => [key, 23 + Math.floor(random() * 77)]));
        rooms.push({ unit, offset, back, name, model, layout, hue, levels });
      }
    }
    return rooms;
  });
}
