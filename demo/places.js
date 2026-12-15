import { slidingDoors, nearEntrance } from './entrances.js';
import * as T from 'three';

// side = 1 on the east sidewalk and -1 on the west. The local +Z axis
// points out the front door. Dimensions are in meters.
export const places = [
  {
    id: 'cafe',
    name: 'Café',
    front: 9,
    z: -20,
    width: 13,
    depth: 11,
    color: 0x915335,
    floor: 0xe3c19c,
    brick: 0xc78258,
  },
  {
    id: 'restaurant',
    name: 'Restaurant',
    front: 29.5,
    z: -26,
    width: 17,
    depth: 13,
    color: 0x873847,
    floor: 0xc99674,
    brick: 0xe7cda1,
  },
  {
    id: 'grocery',
    name: 'Grocery',
    front: 30,
    z: 28,
    width: 21,
    depth: 16,
    color: 0x286250,
    floor: 0xe2dfc8,
    brick: 0xc7bba6,
  },
  {
    id: 'office',
    name: 'Office',
    front: 11,
    z: 23,
    width: 18,
    depth: 14,
    color: 0x34566a,
    floor: 0xbccacf,
    brick: 0x586d76,
  },
].map((p) => {
  const side = Math.sign(p.front - 20);
  const restroom =
    p.id === 'restaurant'
      ? null
      : {
          left: p.width / 2 - 3.4,
          back: -p.depth / 2,
          width: 3.4,
          depth: 2.9,
          sink: 0.88,
          toilet: 2.48,
          door: 1.7,
        };
  return { ...p, restroom, side, x: p.front + (side * p.depth) / 2 };
});

export function seatOffset(id) {
  return id === 'office' ? 0.84 : 0.96;
}

export function businessAccess(x, z) {
  for (const p of places) {
    const lateral = Math.abs(z - p.z);
    if (lateral > p.width / 2 - 0.4 || (x - 20) * p.side < 0) continue;
    const inward = (x - p.front) * p.side;
    // Public path across each forecourt and through the double doors.
    if (inward < 0.5) return lateral < 0.96 && (p.side === 1 ? x >= 25.5 : x <= 14.5);
    if (inward > p.depth - 0.5) return false;
    const depth = p.depth / 2 - inward;
    if (lateral > p.width / 2 - 1.45 && inward < 1.5) return false;
    if (lateral < 2.16 && depth < -p.depth / 2 + 2.3) return false;
    const xLocal = (z - p.z) * p.side;
    if (p.restroom) {
      const r = p.restroom;
      const u = xLocal - r.left,
        v = depth - r.back;
      // Keep clearance from the partition, door jambs and rear fixtures.
      if (u > -0.36 && v < r.depth + 0.36) {
        if (u < 0.36 || v < 1.04) return false;
        if (v > r.depth - 0.36 && Math.abs(u - r.door) > 0.38) return false;
      }
    }
    return !p.furniture.some(([u, v, w, d]) => {
      const dx = Math.abs(xLocal - u),
        dz = depth - v;
      if (p.id === 'office')
        return (dx < 1.38 && Math.abs(dz) < 0.75) || (dx < 0.59 && Math.abs(dz - seatOffset(p.id)) < 0.61);
      if (p.id === 'cafe')
        return dx * dx + dz * dz < 0.95 ** 2 || (dx < 0.59 && Math.abs(Math.abs(dz) - seatOffset(p.id)) < 0.61);
      return dx < w / 2 + 0.32 && Math.abs(dz) < d / 2 + 0.32;
    });
  }
  return false;
}

for (const p of places) {
  // Shared table, shelf and desk footprints drive both rendering and routing.
  const grocery = p.id === 'grocery',
    office = p.id === 'office',
    cafe = p.id === 'cafe';
  const columns = grocery ? [2.4, 5.15, 7.9] : cafe ? [3.5] : [2.8, 6.1];
  const rows = grocery ? [-2.65, 3.15] : cafe ? [-2.5, 0.55, 3.55] : [-3.65, -0.15, 3.35];
  p.furniture = [];
  for (const sign of [-1, 1])
    for (const column of columns)
      for (const v of rows) {
        const u = sign * column,
          w = grocery ? 1.24 : office ? 2.12 : 1.56,
          d = grocery ? 4.2 : office ? 2.2 : 2.55;
        const r = p.restroom;
        if (r && u + w / 2 > r.left && v - d / 2 < r.back + r.depth + 0.8) continue;
        p.furniture.push([u, v, w, d]);
      }
}

function exterior(parent, builder, p, sign) {
  const { width: w, depth: d, color, brick, id } = p;
  const h = id === 'office' ? 10.8 : id === 'grocery' ? 5.1 : 4.1;
  const half = w / 2,
    front = d / 2;
  const facade = new T.Group();
  parent.add(facade);
  const box = builder(facade);
  const trim = 0xf5ecd4,
    dark = 0x263d43,
    glass = 0x709ba7;
  // Leave the ground floor hollow so the entrance actually opens into the shop.
  box(brick, 0, (h + 3.1) / 2, -0.1, w + 0.1, h - 3.1, d - 0.1);
  box(brick, 0, 1.55, -front + 0.04, w, 3.1, 0.18);
  for (const side of [-1, 1]) box(brick, side * (half - 0.04), 1.55, 0, 0.18, 3.1, d);

  box(color, 0, h - 0.53, -front - 0.09, w, 0.6, 0.1);
  for (const s of [-1, 1]) {
    for (let u = 3.1; u < half - 0.6; u += 1.72) {
      box(dark, u * s, 1.52, -front - 0.1, 1.38, 1.72, 0.12);
      box(glass, u * s, 1.52, -front - 0.18, 1.18, 1.51, 0.06);
    }
  }
  const bays = Math.floor((half - 1.35) / 1.8);
  for (const s of [-1, 1]) {
    const span = half - 1.32;
    const x = (s * (half + 1.32)) / 2;
    box(brick, x, h / 2, front, span, h, 0.22);
    box(dark, x, 1.58, front + 0.12, span - 0.54, 2.18, 0.1);
    for (let i = 0; i < bays; i++) {
      const pitch = (span - 0.65) / bays;
      const offset = s * (1.65 + (i + 0.5) * pitch);
      box(glass, offset, 1.6, front + 0.18, pitch - 0.09, 1.96, 0.055);
      box(0xbdd7d9, offset, 2.32, front + 0.215, pitch - 0.09, 0.08, 0.02);
    }
    box(trim, x, 0.44, front + 0.22, span - 0.38, 0.1, 0.38);
    for (let j = 0; j < Math.floor(d / 3); j++) {
      const z = -front + 1.7 + j * 3;
      box(dark, s * (half + 0.09), 1.8, z, 0.1, 1.76, 1.76);
      box(glass, s * (half + 0.16), 1.8, z, 0.05, 1.56, 1.56);
    }
  }
  box(brick, 0, (h + 2.62) / 2, front, 2.65, h - 2.62, 0.23);
  box(color, 0, 3.46, front + 0.17, w, 1.15, 0.16);
  const title = sign.clone();
  title.rotation.x = 0;
  title.position.set(0, 3.45, front + 0.27);
  facade.add(title);
  if (id === 'office') {
    for (const y of [5.42, 8.62]) {
      for (let i = -4; i <= 4; i++) {
        box(glass, i * 1.92, y, front + 0.15, 1.77, 2.29, 0.09);
        for (const s of [-1, 1]) if (Math.abs(i) < 4) box(glass, s * (half + 0.08), y, i * 1.91, 0.08, 2.29, 1.75);
      }
      box(trim, 0, y - 1.29, 0, w + 0.5, 0.16, d + 0.52);
    }
  }
  if (id === 'cafe') {
    for (const s of [-1, 1]) {
      box(0x754438, (s * w) / 4, h + 0.85, 0, Math.hypot(half, 1.9) + 0.57, 0.22, d + 0.7).rotation.z =
        -s * Math.atan2(1.9, half);
      for (let i = 0; i < 16; i++) {
        const x = ((i + 0.5) * half) / 16;
        box(brick, x * s, h + 0.91 * (1 - x / half), 0, half / 16, 1.82 * (1 - x / half), d);
      }
    }
    box(brick, -4, 5.4, -3, 0.9, 2.2, 0.9);
  } else {
    box(trim, 0, h, 0, w + 0.46, 0.26, d + 0.46);
    box(
      id === 'restaurant' ? 0x945a47 : id === 'grocery' ? 0x54746c : 0x566164,
      0,
      h + 0.15,
      0,
      w - 0.45,
      0.08,
      d - 0.45,
    );
    for (const x of [-w / 4, -w / 4 + 2.5]) {
      box(0xbec7c5, x, h + 0.59, -d / 4, 1.9, 0.8, 1.42);
      box(dark, x, h + 1, -d / 4, 1.3, 0.03, 0.92);
    }
  }
  if (id === 'restaurant' || id === 'cafe') {
    const count = id === 'cafe' ? 25 : 33;
    for (let i = 0; i < count; i++) {
      const c = i % 2 ? trim : color;
      const x = (i - (count - 1) / 2) * 0.5;
      box(c, x, 2.78, front + 0.85, 0.5, 0.085, 1.55).rotation.x = 0.19;
      box(c, x, 2.52, front + 1.57, 0.5, 0.2, 0.07);
    }
  } else {
    box(color, 0, 2.8, front + 1.05, 5.8, 0.18, 2.1);
    for (const s of [-1, 1]) box(dark, 2.64 * s, 1.4, front + 1.84, 0.14, 2.8, 0.14);
  }
  return facade;
}

function publicRestroom(interior, builder, place, fixtures) {
  const { left, back, width, depth, door, sink: basin, toilet: seat } = place.restroom;
  const room = new T.Group();
  room.name = place.name + ' restroom';
  room.position.set(left, 0, back);
  interior.add(room);
  const box = builder(room);
  const tile = 0xc2ded8,
    trim = 0x326461;
  box(0xe7efea, width / 2, 0.006, depth / 2, width, 0.012, depth);
  for (let i = 1; i < 7; i++) {
    box(tile, (i * width) / 7, 0.014, depth / 2, 0.018, 0.004, depth);
    box(tile, width / 2, 0.014, (i * depth) / 7, width, 0.004, 0.018);
  }
  box(tile, width / 2, 1.34, 0.18, width, 2.68, 0.12);
  box(tile, 0, 1.15, depth / 2, 0.13, 2.3, depth);
  box(trim, 0, 2.31, depth / 2, 0.15, 0.05, depth);
  for (const sign of [-1, 1]) {
    const span = width / 2 - 0.7,
      x = door + sign * (0.7 + span / 2);
    box(tile, x, 0.52, depth, span, 1.04, 0.13);
    box(trim, x, 1.05, depth, span, 0.06, 0.15);
    box(trim, door + sign * 0.7, 0.58, depth, 0.09, 1.16, 0.16);
  }
  // Sliding panels retract behind the two cutaway partitions.
  const panels = [-1, 1].map((side) => box(0xb58157, door + side * 1.06, 1.04, depth - 0.12, 0.7, 2.08, 0.06));
  function closeDoor(amount) {
    panels.forEach((panel, i) => {
      panel.position.x = door + (i ? 1 : -1) * (1.06 - 0.71 * amount);
      panel.visible = amount > 0;
    });
  }
  closeDoor(0);
  const toilet = fixtures.toilet.clone(),
    sink = fixtures.sink.clone();
  toilet.rotation.y = 0;
  toilet.position.set(seat, 0.012, 0.66);
  sink.position.set(basin, 0.012, 0.56);
  room.add(toilet, sink);
  box(trim, basin, 1.56, 0.25, 0.86, 0.92, 0.05);
  box(0xaccbd7, basin, 1.56, 0.29, 0.78, 0.84, 0.04);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#205451';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = 'white';
  ctx.font = 'bold 96px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('WC', 128, 99);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const sign = new T.Mesh(new T.PlaneGeometry(1.28, 0.64), new T.MeshBasicMaterial({ map }));
  sign.position.set(seat, 2.2, 0.44);
  sign.rotation.x = -0.62;
  room.add(sign);
  return { place, interior, toilet, sink, sign, closeDoor };
}

// Share one screen and keyboard texture across the office.
function officeMaterials() {
  function surface(w, h, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    paint(canvas.getContext('2d'));
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    return new T.MeshBasicMaterial({ map });
  }
  const screen = surface(256, 128, (ctx) => {
    ctx.fillStyle = '#e9f3ef';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#28645a';
    ctx.fillRect(0, 0, 256, 16);
    ctx.fillRect(0, 0, 36, 128);
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i === 0 ? '#dd9b55' : '#86aba8';
      ctx.fillRect(6, 25 + i * 14, 22, 5);
      ctx.fillRect(46, 25 + i * 14, 40 + ((i * 23) % 42), 5);
      ctx.fillStyle = '#438991';
      const h = 25 + ((i * 33) % 61);
      ctx.fillRect(138 + i * 16, 116 - h, 11, h);
    }
  });
  const keys = surface(336, 96, (ctx) => {
    ctx.fillStyle = '#596565';
    ctx.fillRect(0, 0, 336, 96);
    ctx.fillStyle = '#f5eedc';
    for (let i = 0; i < 14; i++) for (let j = 0; j < 4; j++) ctx.fillRect(i * 24 + 2, j * 24 + 2, 20, 20);
    ctx.fillRect(98, 74, 140, 20);
  });
  return { screen, keys };
}

export function storefronts(site, builder, fixtures) {
  const { screen, keys } = officeMaterials();
  const restrooms = [];
  const refreshments = new Map();
  const walkway = builder(site);
  const floors = [],
    buildings = [];
  const walnut = 0x75442e,
    oak = 0xd1a16b,
    ink = 0x243b43,
    cream = 0xfff2d7;
  const cylinder = new T.CylinderGeometry(1, 1, 1, 24);
  const fruit = new T.IcosahedronGeometry(1, 1);
  const parasol = new T.ConeGeometry(1.16, 0.43, 10);
  for (const place of places) {
    const { id, x, z, name, color, floor, width, depth, side, front } = place;
    const half = width / 2,
      end = depth / 2;
    const curb = side === 1 ? 26.4 : 13.6;
    floors.push(walkway(0xd5cbb6, (front + curb) / 2, -0.17, z, Math.abs(curb - front), 0.1, width));
    for (const j of [-1, 1]) {
      walkway(0x956347, (front + curb) / 2, 0.16, z + j * (half - 0.55), 1.26, 0.56, 0.88);
      walkway(0x55854a, (front + curb) / 2, 0.68, z + j * (half - 0.55), 1.34, 0.61, 0.94);
    }
    if (id === 'cafe') {
      const patio = (curb + front) / 2 + 0.25;
      for (const offset of [-3.5, 3.5]) {
        const row = z + offset;
        walkway(ink, patio, 1.03, row, 0.04, 2.3, 0.04, cylinder);
        walkway(oak, patio, 0.62, row, 0.55, 0.09, 0.55, cylinder);
        walkway(0xca603e, patio, 2.22, row, 1, 1, 1, parasol);
        for (const j of [-1, 1]) {
          walkway(walnut, patio, 0.14, row + j * 0.9, 0.44, 0.5, 0.44);
          walkway(cream, patio, 0.4, row + j * 0.9, 0.49, 0.07, 0.49);
          walkway(walnut, patio, 0.6, row + j * 1.12, 0.48, 0.48, 0.07);
        }
      }
    }
    const room = new T.Group();
    room.position.set(x, -0.12, z);
    room.rotation.y = (-side * Math.PI) / 2;
    const interior = new T.Group();
    room.add(interior);
    site.add(room);
    const box = builder(interior);
    const round = (c, x, y, z, r, h) => box(c, x, y, z, r, h, r, cylinder);
    floors.push(builder(room)(floor, 0, -0.08, 0, width, 0.16, depth));
    box(cream, 0, 1.55, -end + 0.07, width, 3.1, 0.14);
    for (const s of [-1, 1]) {
      box(color, (half - 0.08) * s, 1.12, 0, 0.16, 2.24, depth);
      box(color, (s * (half + 1.2)) / 2, 0.31, end - 0.09, half - 1.2, 0.62, 0.18);
      box(oak, (s * (half + 1.2)) / 2, 0.65, end - 0.09, half - 1.2, 0.08, 0.22);
      box(ink, s * 1.22, 0.57, end - 0.08, 0.13, 1.14, 0.18);
      round(walnut, s * (half - 0.72), 0.27, end - 0.72, 0.31, 0.54);
      box(0x4f8659, s * (half - 0.72), 0.91, end - 0.72, 0.47, 0.69, 0.47, fruit);
      for (let u = 3.1; u < half - 0.6; u += 1.72) {
        if (place.restroom && u * s + 0.69 > place.restroom.left) continue;
        box(color, u * s, 1.52, -end + 0.17, 1.38, 1.72, 0.06);
        box(0xb8d8df, u * s, 1.52, -end + 0.22, 1.18, 1.51, 0.06);
        box(cream, u * s, 1.53, -end + 0.27, 1.18, 0.05, 0.04);
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 144;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#' + color.toString(16);
    ctx.fillRect(0, 0, 768, 144);
    ctx.fillStyle = '#fff4da';
    ctx.font = 'bold 78px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(name.toUpperCase(), 384, 100);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const sign = new T.Mesh(new T.PlaneGeometry(4.8, 0.9), new T.MeshBasicMaterial({ map }));
    sign.position.set(0, 2.64, -end + 0.49);
    sign.rotation.x = -0.53;
    interior.add(sign);
    const facade = exterior(room, builder, place, sign);
    const doors = slidingDoors(room, builder, end + 0.05);
    buildings.push({ facade, interior, place, doors });
    function chair(x, z, dir) {
      box(ink, x, 0.23, z, 0.34, 0.46, 0.34);
      box(color, x, 0.48, z, 0.54, 0.12, 0.55);
      box(color, x, 0.77, z + dir * 0.24, 0.54, 0.58, 0.09);
    }
    if (place.restroom) restrooms.push(publicRestroom(interior, builder, place, fixtures));
    const tables = [];
    refreshments.set(place, tables);
    for (const [x, depth] of place.furniture) {
      const table = {};
      tables.push(table);
      if (id === 'office' || id === 'cafe') {
        const dx = id === 'office' ? 0.46 : 0.28;
        const dz = id === 'office' ? 0.28 : 0.34;
        round(cream, x + dx, 0.85, depth + dz, 0.14, 0.02);
        table.apple = box(0xc84831, x + dx, 0.938, depth + dz, 0.078, 0.082, 0.078, fruit);
      }
      const u = Math.abs(x);
      if (id === 'grocery') {
        box(walnut, x, 0.53, depth, 1.1, 1.06, 4.18);
        box(oak, x, 1.11, depth, 1.24, 0.09, 4.2);
        for (let i = 0; i < 9; i++) {
          const c = [0xd84532, 0xf8b342, 0x8cbe52, 0xffdd6b][(Math.floor(i / 3) + Math.floor(u)) % 4];
          for (const dx of [-0.28, 0.28]) box(c, x + dx, 1.28, depth + i * 0.45 - 1.8, 0.19, 0.18, 0.19, fruit);
        }
      } else if (id === 'office') {
        for (const dx of [-0.87, 0.87]) box(ink, x + dx, 0.38, depth, 0.09, 0.76, 0.75);
        box(oak, x, 0.79, depth, 2.12, 0.08, 0.86);
        box(ink, x, 1.04, depth - 0.18, 0.1, 0.42, 0.08);
        box(ink, x, 1.32, depth - 0.14, 1.02, 0.58, 0.09);
        table.display = new T.Mesh(new T.PlaneGeometry(0.91, 0.47), screen);
        table.display.position.set(x, 1.32, depth - 0.09);
        table.display.visible = false;
        interior.add(table.display);
        const keyboard = new T.Mesh(new T.PlaneGeometry(0.62, 0.17), keys);
        keyboard.position.set(x, 0.871, depth + 0.32);
        keyboard.rotation.x = -Math.PI / 2;
        interior.add(keyboard);
        box(cream, x, 0.85, depth + 0.32, 0.63, 0.04, 0.18);
        chair(x, depth + seatOffset(id), 1);
      } else {
        round(ink, x, 0.39, depth, 0.14, 0.78);
        if (id === 'cafe') round(oak, x, 0.8, depth, 0.63, 0.09);
        else box(cream, x, 0.8, depth, 1.56, 0.09, 1.16);
        for (const s of [-1, 1]) {
          chair(x, depth + s * seatOffset(id), s);
          if (id === 'cafe') {
            const cup = round(cream, x, 0.92, depth + s * 0.42, 0.085, 0.15);
            const coffee = round(walnut, x, 0.997, depth + s * 0.42, 0.075, 0.012);
            cup.attach(coffee);
            if (s === 1) table.cup = cup;
          } else round(0xe5d3b7, x, 0.86, depth + s * 0.36, 0.19, 0.035);
        }
        round(color, x, 0.94, depth, 0.09, 0.2);
        box(0x63955d, x, 1.11, depth, 0.14, 0.15, 0.14, fruit);
      }
    }
    const counter = 1.16 - end;
    box(color, 0, 0.5, counter, 3.42, 1, 0.72);
    box(oak, 0, 1.04, counter, 3.56, 0.09, 0.84);
    box(ink, 0.96, 1.29, counter, 0.53, 0.4, 0.13);
    if (id === 'cafe') {
      box(ink, -0.7, 1.34, counter, 0.89, 0.52, 0.47);
      box(0xb1bfc1, -0.7, 1.45, counter + 0.28, 0.88, 0.19, 0.13);
      for (const x of [-0.91, -0.54]) round(cream, x, 1.17, counter + 0.31, 0.094, 0.14);
    }
  }
  function reveal(focus) {
    for (const { place, interior, facade } of buildings) {
      facade.visible = focus !== place;
      interior.visible = !facade.visible;
      interior.userData.cutaway = !facade.visible;
    }
  }
  function updateDoors(positions, dt) {
    for (const { place, doors, interior } of buildings) {
      const open = doors(nearEntrance(positions, place.front, place.z), dt);
      interior.visible = interior.userData.cutaway || open;
    }
  }
  return { floors, reveal, restrooms, refreshments, updateDoors };
}
