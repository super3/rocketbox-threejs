import * as T from 'three';
import { center } from './building.js';

function builder(parent) {
  const cube = new T.BoxGeometry();
  const materials = new Map();
  return (color, x, y, z, w, h, d, geometry = cube) => {
    if (!materials.has(color)) materials.set(color, new T.MeshStandardMaterial({ color }));
    const part = new T.Mesh(geometry, materials.get(color));
    part.position.set(x, y, z);
    part.scale.set(w, h, d);
    part.receiveShadow = true;
    part.castShadow = h > 0.15;
    parent.add(part);
    return part;
  };
}

const ivory = 0xf2e6cf, metal = 0x284449, glass = 0x699ca8, oak = 0xc88d59;
export function lobby(parent, level) {
  const group = new T.Group();
  group.position.z = center;
  parent.add(group);
  const box = builder(group);
  const floor = box(0xcebfac, -0.3, -0.08, 0, 24.6, 0.16, 2.4);
  const lift = box(metal, -2.42, 1.28, 0, 2.68, 2.56, 2.22);
  const stairs = [];
  for (const side of [-1, 1]) {
    for (const x of [-2.89, -1.95]) box(0xa3b6b8, x, 1, side * 1.12, 0.92, 2, 0.025);
    for (let i = 1; i <= 3; i++)
      box(i === level ? 0xffcb72 : 0x607575, -2.9 + i * 0.24, 2.26, side * 1.12, 0.16, 0.12, 0.03);
    box(0xeeb56a, -1.29, 1, side * 1.12, 0.09, 0.15, 0.04);
    box(oak, 0.96, 1.82, side * 1.03, 4.9, 0.065, 0.065).rotation.z = -0.54;
    for (let i = 0; i <= 7; i++) box(metal, -0.91 + i * 0.54, 2.72 - i * 0.32, side * 1.03, 0.035, 0.44, 0.035);
  }
  for (let i = 0; i < 15; i++) {
    const h = (15 - i) * 0.17;
    stairs.push(box(ivory, -0.94 + i * 0.28, h / 2, 0, 0.28, h, 2));
    stairs.push(box(oak, -0.94 + i * 0.28, h, 0, 0.28, 0.04, 2));
  }
  if (level === 1) {
    // Recess the eighteen mail slots into the side of the lift by the entry.
    box(oak, -2.42, 1.04, 1.15, 2.42, 1.88, 0.08);
    for (let i = 0; i < 18; i++) {
      const x = -2.42 + (i % 3 - 1) * 0.76, y = 0.4 + Math.floor(i / 3) * 0.27;
      box(metal, x, y, 1.21, 0.72, 0.25, 0.08);
      box(0xffd387, x, y, 1.26, 0.34, 0.035, 0.03);
    }
    box(0xab6848, 10.4, 0.014, 0, 2.65, 0.028, 2.1);
    for (const z of [-0.96, 0.96]) box(ivory, 10.4, 0.03, z, 2.55, 0.01, 0.03);
  }
  return { floor, lift, stairs };
}

export function street(scene) {
  const site = new T.Group();
  site.position.z = center;
  scene.add(site);
  const box = builder(site);
  box(0x99b77c, 0, -0.45, 0, 110, 0.4, 110);
  box(0x505d67, 20, -0.24, 0, 8, 0.05, 110);
  for (const x of [14.8, 25.2]) {
    box(0xd6d1bf, x, -0.18, 0, 2.4, 0.22, 110);
    for (let z = -54; z < 55; z += 2) box(0xb4b3a7, x, -0.066, z, 2.4, 0.01, 0.026);
  }
  for (let z = -54; z < 55; z += 4) box(0xffdb8b, 20, -0.208, z, 0.12, 0.02, 2);
  for (const x of [16.4, 23.6]) box(ivory, x, -0.209, 0, 0.09, 0.015, 110);
  for (let i = 0; i < 8; i++) box(ivory, 16.92 + i * 0.88, -0.19, 0, 0.47, 0.03, 2.6);
  box(ivory, 12.78, -0.12, 0, 1.7, 0.2, 3);
  const crown = new T.IcosahedronGeometry(1, 1);
  for (const x of [-15, 12.95, 28]) {
    for (const z of [-17, -12, -7, -3.6, 4.2, 9, 14, 19]) {
      box(0x825039, x, 0.89, z, 0.25, 2.2, 0.25);
      box(z > 0 ? 0x487d54 : 0x588454, x, 2.46, z, 1.24, 1.58, 1.24, crown);
      box(0x78a655, x + 0.36, 3.12, z + 0.26, 0.93, 1.05, 0.96, crown);
    }
  }
  for (const z of [-9, 9]) {
    box(metal, 15.52, 1.94, z, 0.105, 4, 0.105);
    box(metal, 16.13, 3.93, z, 1.3, 0.11, 0.12);
    box(ivory, 16.71, 3.85, z, 0.68, 0.12, 0.38);
  }
  const shell = new T.Group();
  site.add(shell);
  const wall = builder(shell);
  for (let level = 0; level < 3; level++) {
    const y = level * 2.85;
    wall(level ? 0xd6926e : 0xa86046, -0.3, y + 1.38, 0, 24.6, 2.84, 19.32);
    wall(ivory, -0.3, y + 2.8, 0, 24.94, 0.19, 19.62);
    for (const side of [-1, 1]) {
      for (const x of [-10.6, -6.4, -2.3, 1.7, 5.8, 10]) {
        wall(metal, x, y + 1.5, side * 9.69, 2.25, 1.54, 0.1);
        for (const dx of [-0.51, 0.51]) wall(glass, x + dx, y + 1.5, side * 9.76, 0.94, 1.34, 0.05);
        wall(ivory, x, y + 0.71, side * 9.81, 2.45, 0.1, 0.32);
      }
      for (const z of [-7, -3.6, 3.6, 7]) {
        wall(metal, -0.3 + side * 12.32, y + 1.5, z, 0.12, 1.54, 2);
        wall(glass, -0.3 + side * 12.4, y + 1.5, z, 0.05, 1.34, 1.8);
      }
    }
  }
  wall(metal, -0.3, 8.59, 0, 24.45, 0.11, 19.35);
  wall(ivory, -2.42, 9, 0, 3.1, 0.8, 3.2);
  wall(metal, 12.12, 4.24, 0, 0.4, 8.5, 4.1);
  for (let i = 0; i < 3; i++) for (const z of [-0.9, 0.9])
    wall(glass, 12.35, 1.31 + i * 2.85, z, 0.08, 2.48, 1.68);
  wall(oak, 12.94, 2.71, 0, 1.92, 0.18, 4.72);
  for (const z of [-0.17, 0.17]) wall(ivory, 12.43, 1.11, z, 0.06, 0.76, 0.06);
  return shell;
}
