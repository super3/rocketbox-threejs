import { park } from './park.js';
import * as T from 'three';
import { stairPoint } from './transit.js';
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

const ivory = 0xf2e6cf,
  metal = 0x284449,
  glass = 0x699ca8,
  oak = 0xc88d59;
export function lobby(parent, level) {
  const group = new T.Group();
  group.position.z = center;
  parent.add(group);
  const box = builder(group);
  const floor = [
    box(0xcebfac, -8.18, -0.08, 0, 8.84, 0.16, 2.4),
    box(0xcebfac, -0.99, -0.08, 0, 0.2, 0.16, 2.4),
    box(0xcebfac, 7.5, -0.08, 0, 9, 0.16, 2.4),
  ];
  const lift = new T.Group();
  group.add(lift);
  const cab = builder(lift);
  cab(metal, -2.42, 1.28, -1.05, 2.68, 2.56, 0.12);
  cab(metal, -2.42, -1.36, 0, 2.66, 0.12, 2.36);
  for (const z of [-1.13, 1.13]) cab(metal, -2.42, -0.57, z, 2.67, 1.58, 0.14);
  for (const x of [-3.68, -1.16]) cab(metal, x, -0.63, 0, 0.15, 1.37, 2.26);
  const platform = cab(0x607575, -2.42, 0.01, 0, 2.36, 0.02, 1.98);
  function raise(offset) {
    platform.position.y = offset + 0.01;
  }
  cab(metal, -2.42, 2.38, 1.06, 2.68, 0.36, 0.13);
  const lights = [1, 2, 3].map((i) => cab(0x607575, -2.9 + i * 0.24, 2.36, 1.14, 0.16, 0.12, 0.03));
  for (const light of lights) light.material = light.material.clone();
  function indicator(n) {
    lights.forEach((light, i) => light.material.color.setHex(n === i + 1 ? 0xffcb72 : 0x607575));
  }
  indicator(level);
  const doors = [];
  const stairs = [];
  for (const side of [-1, 1]) {
    cab(metal, -2.42 + side * 1.28, 1.28, 0, 0.12, 2.56, 2.2);
    cab(metal, -2.42 + side * 0.99, 1.1, 1.08, 0.62, 2.2, 0.12);
    doors.push(cab(0xb9c9ca, -2.42 + side * 0.345, 1.1, 0.99, 0.68, 2.2, 0.06));
    cab(0xeeb56a, -2.42 + side * 0.87, 1, 1.16, 0.09, 0.15, 0.04);
  }
  // Two half flights share the shaft. The stair below the current floor
  // is visible through the opening, with its landing one half level down.
  const stairwell = new T.Group();
  group.add(stairwell);
  const rail = builder(stairwell);
  rail(metal, 1.06, -1.53, 0, 3.92, 0.1, 2.4);
  rail(ivory, -0.89, -0.66, 0, 0.08, 1.65, 2.4);
  for (const z of [-1.17, 1.17]) rail(ivory, 1.06, -0.76, z, 3.92, 1.52, 0.06);
  for (const side of [-1, 1]) {
    const up = side === -1;
    const closed = up ? level === 3 : level === 1;
    const z = side * 0.57;
    const rise = up ? 1 : -1;
    rail(ivory, 1.05, 0.26, side * 1.14, 3.96, 0.52, 0.12);
    rail(oak, 1.05, 0.9, side * 1.14, 4, 0.08, 0.13);
    for (let i = 0; i < 9; i++) rail(metal, -0.87 + i * 0.48, 0.69, side * 1.14, 0.045, 0.42, 0.045);
    if (closed) {
      rail(ivory, 1.06, -0.08, z, 3.9, 0.16, 1.14);
      rail(metal, 2.98, 0.42, z, 0.09, 0.84, 1.1);
      rail(oak, 2.98, 0.87, z, 0.13, 0.07, 1.1);
      continue;
    }
    rail(oak, -0.2, rise * 1.28 - 0.06, z, 1.28, 0.12, 1.14);
    for (let i = 1; i <= 8; i++) {
      const p = stairPoint(i, up);
      rail(ivory, p.x, p.y - 0.14, z, 0.32, 0.26, 1.08);
      rail(oak, p.x, p.y - 0.02, z, 0.33, 0.04, 1.09);
      rail(metal, p.x, p.y + 0.37, side * 0.05, 0.037, 0.74, 0.037);
    }
    rail(metal, 1.75, 0.72 * rise + 0.74, side * 0.05, 2.87, 0.067, 0.07).rotation.z = -rise * Math.atan(0.5);
  }
  stairs.push(...stairwell.children);
  function openLift(t) {
    doors[0].position.x = -2.765 - t * 0.6;
    doors[1].position.x = -2.075 + t * 0.6;
  }
  const entry = [];
  if (level === 1) {
    // Reception and a bank of eighteen mailboxes face the entrance rug.
    box(0xe5d3b7, 7.95, 0.002, 0, 7.92, 0.004, 2.4);
    box(0xb46547, 9.9, 0.014, 0, 3.7, 0.028, 2.05);
    for (const z of [-0.94, 0.94]) box(ivory, 9.9, 0.03, z, 3.56, 0.01, 0.03);
    box(metal, 6.52, 0.97, -1.18, 3.98, 1.94, 0.12);
    for (let i = 0; i < 18; i++) {
      const x = 5.02 + (i % 6) * 0.6,
        y = 0.46 + Math.floor(i / 6) * 0.34;
      box(oak, x, y, -1.08, 0.56, 0.31, 0.1);
      box(metal, x, y, -1.02, 0.31, 0.038, 0.03);
    }
    const sign = document.createElement('canvas');
    sign.width = 768;
    sign.height = 112;
    const ctx = sign.getContext('2d');
    ctx.fillStyle = '#254449';
    ctx.fillRect(0, 0, 768, 112);
    ctx.font = 'bold 72px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe5ad';
    ctx.fillText('L O B B Y', 384, 82);
    const map = new T.CanvasTexture(sign);
    map.colorSpace = T.SRGBColorSpace;
    const label = new T.Mesh(new T.PlaneGeometry(3.86, 0.56), new T.MeshBasicMaterial({ map }));
    label.position.set(6.52, 1.61, -1.04);
    label.rotation.x = -0.4;
    group.add(label);
    box(metal, 6.3, 0.48, -0.32, 2.74, 0.96, 0.62);
    box(oak, 6.3, 0.99, -0.32, 2.9, 0.09, 0.72);
    for (let i = 0; i < 17; i++) box(oak, 5.02 + i * 0.16, 0.45, 0.006, 0.055, 0.83, 0.04);
    box(metal, 6.85, 1.24, -0.32, 0.61, 0.39, 0.07);
    box(ivory, 5.62, 1.06, -0.23, 0.45, 0.05, 0.28);
    for (const x of [8.94, 9.83, 10.72]) {
      box(oak, x, 0.23, -1.04, 0.86, 0.42, 0.72);
      box(0x558f86, x, 0.48, -1.04, 0.87, 0.15, 0.74);
      box(0x396a61, x, 0.78, -1.36, 0.87, 0.63, 0.14);
    }
    for (const z of [-1.02, 1.02]) {
      box(ivory, 11.57, 0.31, z, 0.46, 0.62, 0.46);
      box(0x4e8357, 11.57, 0.96, z, 0.36, 0.58, 0.36, new T.IcosahedronGeometry(1, 1));
    }
    entry.push(box(0xc19a64, 11.93, 0.036, 0, 0.14, 0.06, 1.66));
  }
  return { floor, lift, stairs, openLift, indicator, entry, raise };
}

export function street(scene) {
  const site = new T.Group();
  site.position.z = center;
  scene.add(site);
  const box = builder(site);
  // Leave the footprint open below the descending stairs.
  for (const side of [-1, 1]) {
    box(0x99b77c, side * 34, -0.45, 0, 42, 0.4, 110);
    box(0x99b77c, 0, -0.45, side * 32.5, 26, 0.4, 45);
  }
  box(0x99b77c, -12.8, -0.45, 0, 0.4, 0.4, 20);
  box(0x99b77c, 12.5, -0.45, 0, 1, 0.4, 20);
  for (const side of [-1, 1]) box(0x99b77c, -0.3, -0.45, side * 9.83, 24.6, 0.4, 0.34);
  box(0x505d67, 20, -0.24, 0, 8, 0.05, 110);
  for (const x of [14.8, 25.2]) {
    box(0xd6d1bf, x, -0.18, 0, 2.4, 0.22, 110);
    for (let z = -54; z < 55; z += 2) box(0xb4b3a7, x, -0.066, z, 2.4, 0.01, 0.026);
  }
  for (let z = -54; z < 55; z += 4) box(0xffdb8b, 20, -0.208, z, 0.12, 0.02, 2);
  for (const x of [16.4, 23.6]) box(ivory, x, -0.209, 0, 0.09, 0.015, 110);
  for (let i = 0; i < 8; i++) box(ivory, 16.92 + i * 0.88, -0.19, 0, 0.47, 0.03, 2.6);
  box(ivory, 12.78, -0.12, 0, 1.7, 0.2, 3);
  park(site);
  for (const z of [-9, 9]) {
    box(metal, 15.52, 1.94, z, 0.105, 4, 0.105);
    box(metal, 16.13, 3.93, z, 1.3, 0.11, 0.12);
    box(ivory, 16.71, 3.85, z, 0.68, 0.12, 0.38);
  }
  const pavement = site.children.filter((part) => part.position.y < 0);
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
  for (let i = 0; i < 3; i++) for (const z of [-0.9, 0.9]) wall(glass, 12.35, 1.31 + i * 2.85, z, 0.08, 2.48, 1.68);
  wall(oak, 12.94, 2.71, 0, 1.92, 0.18, 4.72);
  for (const z of [-0.17, 0.17]) wall(ivory, 12.43, 1.11, z, 0.06, 0.76, 0.06);
  const entrance = wall(metal, 12.48, 1.25, 0, 0.02, 2.5, 3.7);
  entrance.material = new T.MeshBasicMaterial({ visible: false });
  return { shell, pavement, entrance };
}
