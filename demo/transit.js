import { businessAccess } from './places.js';
import { Vector3 } from 'three';
import { navigationGrid } from './studio-path.js';
import { center } from './building.js';

export const mark = (x, z = 0) => new Vector3(x, 0, center + z);
export const stops = {
  lift: mark(-2.42, 1.96),
  cabin: mark(-2.42),
  bottom: mark(3.48, -0.57),
  landing: mark(3.48, 0.57),
  lobby: mark(9.55, -2.45),
  exit: mark(11.45),
  sidewalk: mark(14.7),
};

// Route pedestrians down either sidewalk and across the marked crossing.
export function streetPaths() {
  function open(x, z) {
    const d = Math.abs(z - center);
    if (d > 40) return false;
    if ((x >= 13.94 && x <= 15.2) || (x >= 24.38 && x <= 26.04)) return true;
    if (x >= 15.2 && x <= 24.38 && (Math.abs(z - center + 22) <= 0.82 || Math.abs(z - center - 24) <= 0.82))
      return true;
    if (d > 11.7) return businessAccess(x, z - center);
    if (x >= 12.5 && x <= 46.7 && d <= 0.82) return true;
    if (x < 25 || x > 46.7) return false;
    return d >= 10.3 || [31, 40.5, 46].some((lane) => Math.abs(x - lane) <= 0.7);
  }
  return navigationGrid(open, { width: 560, height: 840, x0: -65, z0: -350, scale: 10, startX: 14.7, startZ: center });
}

export function streetHeight(x) {
  if (x > 26.4) return -0.12;
  if (x < 13.6) return x < 12.5 ? -0.12 : -0.02;
  return x > 16 && x < 24 ? -0.19 : -0.066;
}

// Both flights meet at the same half-level landing.
export function stairPoint(i, up) {
  return mark(3.16 - i * 0.32, up ? -0.57 : 0.57).setY((up ? 1 : -1) * i * 0.16);
}
