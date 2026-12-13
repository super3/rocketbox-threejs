import * as T from 'three';

// Local x runs along the storefront. Local z points toward the park.
export const places = [
  { id: 'cafe', name: 'Café', z: -15, color: 0x99532e, floor: 0xe3c19c },
  { id: 'restaurant', name: 'Restaurant', z: -5, color: 0x913c47, floor: 0xc99674 },
  { id: 'grocery', name: 'Grocery', z: 5, color: 0x33705b, floor: 0xe2dfc8 },
  { id: 'office', name: 'Office', z: 15, color: 0x355875, floor: 0xbccacf },
];

// Each bay leaves a central aisle and a cross aisle behind the entrance.
export function businessAccess(x, z) {
  if (x >= 47 && x <= 49.75 && Math.abs(z) <= 19.5) return true;
  return places.some((place) => {
    const side = Math.abs(z - place.z);
    if (side < 0.92 && x >= 49.7 && x <= 55.6) return true;
    if (side > 3.43 || x < 50.52 || x > 56.06) return false;
    if (x <= 51.35 || side <= 1.07) return true;
    if (place.id === 'grocery') return side >= 2.6 && side <= 2.72;
    return side <= 1.48;
  });
}

export function storefronts(site, builder) {
  const walkway = builder(site);
  const floors = [walkway(0xd5cbb6, 48.5, -0.17, 0, 3, 0.1, 40)];
  const walnut = 0x75442e,
    oak = 0xd1a16b,
    ink = 0x243b43,
    cream = 0xfff2d7;
  const cylinder = new T.CylinderGeometry(1, 1, 1, 24);
  const fruit = new T.IcosahedronGeometry(1, 1);
  for (const { id, z, name, color, floor } of places) {
    const room = new T.Group();
    room.position.set(54, -0.12, z);
    room.rotation.y = -Math.PI / 2;
    site.add(room);
    const box = builder(room);
    const round = (c, x, y, z, r, h) => box(c, x, y, z, r, h, r, cylinder);
    floors.push(box(floor, 0, -0.08, 0, 9.8, 0.16, 8));
    box(cream, 0, 1.55, -3.93, 9.8, 3.1, 0.14);
    for (const s of [-1, 1]) {
      box(color, 4.82 * s, 1.12, 0, 0.16, 2.24, 8);
      box(color, s * 3.02, 0.31, 3.91, 3.65, 0.62, 0.18);
      box(oak, s * 3.02, 0.65, 3.91, 3.65, 0.08, 0.22);
      box(ink, s * 1.22, 0.57, 3.92, 0.13, 1.14, 0.18);
      round(walnut, s * 4.16, 0.27, 3.3, 0.31, 0.54);
      box(0x4f8659, s * 4.16, 0.91, 3.3, 0.47, 0.69, 0.47, fruit);
      for (const x of [2.15, 3.58]) {
        box(color, x * s, 1.52, -3.83, 1.2, 1.72, 0.06);
        box(0xb8d8df, x * s, 1.52, -3.78, 1, 1.51, 0.06);
        box(cream, x * s, 1.53, -3.73, 1, 0.05, 0.04);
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
    sign.position.set(0, 2.64, -3.51);
    sign.rotation.x = -0.53;
    room.add(sign);
    function chair(x, z, dir) {
      box(ink, x, 0.23, z, 0.34, 0.46, 0.34);
      box(color, x, 0.48, z, 0.54, 0.12, 0.55);
      box(color, x, 0.77, z + dir * 0.24, 0.54, 0.58, 0.09);
    }
    if (id === 'grocery') {
      for (const side of [-1, 1]) {
        for (const x of [1.86, 3.47]) {
          box(walnut, x * side, 0.53, 0, 0.76, 1.06, 4.18);
          for (const y of [0.63, 1.11]) {
            box(oak, x * side, y, 0, 0.92, 0.09, 4.2);
            for (let i = 0; i < 9; i++) {
              const c = [0xd84532, 0xf8b342, 0x8cbe52, 0xffdd6b][Math.floor(i / 3) + (side > 0 ? 1 : 0)];
              for (const dx of [-0.24, 0.24]) box(c, x * side + dx, y + 0.17, i * 0.45 - 1.8, 0.17, 0.17, 0.18, fruit);
            }
          }
        }
      }
    } else {
      for (const x of [-2.6, 2.6])
        for (const depth of [-1.2, 1.27]) {
          if (id === 'office') {
            for (const dx of [-0.87, 0.87]) box(ink, x + dx, 0.38, depth, 0.09, 0.76, 0.75);
            box(oak, x, 0.79, depth, 2.12, 0.08, 0.86);
            box(ink, x, 1.04, depth - 0.14, 0.1, 0.42, 0.12);
            box(ink, x, 1.32, depth - 0.14, 1.02, 0.58, 0.09);
            box(0x75adc9, x, 1.32, depth - 0.08, 0.91, 0.47, 0.03);
            box(cream, x, 0.85, depth + 0.24, 0.63, 0.04, 0.18);
            chair(x, depth + 0.77, 1);
          } else {
            round(ink, x, 0.39, depth, 0.14, 0.78);
            if (id === 'cafe') round(oak, x, 0.8, depth, 0.63, 0.09);
            else box(cream, x, 0.8, depth, 1.56, 0.09, 1.16);
            for (const s of [-1, 1]) {
              chair(x, depth + s * 0.96, s);
              if (id === 'cafe') {
                round(cream, x, 0.92, depth + s * 0.37, 0.102, 0.15);
                round(walnut, x, 1, depth + s * 0.37, 0.086, 0.012);
              } else round(0xe5d3b7, x, 0.86, depth + s * 0.36, 0.19, 0.035);
            }
            round(color, x, 0.94, depth, 0.09, 0.2);
            box(0x63955d, x, 1.11, depth, 0.14, 0.15, 0.14, fruit);
          }
        }
    }
    box(color, 0, 0.5, -2.84, 3.42, 1, 0.72);
    box(oak, 0, 1.04, -2.84, 3.56, 0.09, 0.84);
    box(ink, 0.96, 1.29, -2.84, 0.53, 0.4, 0.13);
    if (id === 'cafe') {
      box(ink, -0.7, 1.34, -2.84, 0.89, 0.52, 0.47);
      box(0xb1bfc1, -0.7, 1.45, -2.56, 0.88, 0.19, 0.13);
      for (const x of [-0.91, -0.54]) round(cream, x, 1.17, -2.53, 0.094, 0.14);
    }
  }
  return floors;
}
