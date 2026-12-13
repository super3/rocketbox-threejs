import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Batch the small branches, leaves, flowers and paving into one static mesh.
export function park(site) {
  const pieces = [];
  const ball = new T.IcosahedronGeometry(1, 1);
  const cube = new T.BoxGeometry().toNonIndexed();
  const trunk = new T.CylinderGeometry(0.7, 1, 1, 7).toNonIndexed();
  const disk = new T.CylinderGeometry(1, 1, 1, 40).toNonIndexed();
  const rng = () => T.MathUtils.seededRandom();
  T.MathUtils.seededRandom(423);
  function shape(source, color, x, y, z, w, h, d, angle = 0) {
    const g = source.clone();
    g.scale(w, h, d);
    g.rotateZ(angle);
    g.translate(x, y, z);
    const c = new T.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    pieces.push(g);
  }
  function tree(x, z, size) {
    const s = size * (0.85 + 0.34 * rng());
    const greens = [
      [0x386a49, 0x52884c, 0x81a94e],
      [0x295f54, 0x42816a, 0x6f9e66],
      [0x75813c, 0x96aa4a, 0xb8bd59],
      [0x9e5734, 0xc87836, 0xe7a64c],
    ];
    const palette = greens[Math.floor(rng() * 3.36)];
    shape(trunk, 0x704a36, x, 1.12 * s - 0.2, z, 0.17 * s, 2.34 * s, 0.17 * s);
    for (const sign of [-1, 1])
      shape(trunk, 0x704a36, x + sign * 0.34 * s, 1.76 * s, z, 0.094 * s, 1.46 * s, 0.094 * s, -sign * 0.58);
    const phase = rng() * 6.28;
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + phase;
      const r = (i < 6 ? 0.81 : 0.34) * s;
      const width = s * (0.72 + 0.44 * rng());
      shape(
        ball,
        palette[Math.floor(i / 3)],
        x + r * Math.cos(a),
        (2.22 + i * 0.154 + rng() * 0.32) * s,
        z + r * Math.sin(a),
        width,
        width * 1.12,
        width,
        a,
      );
    }
  }
  for (const x of [-15, 12.9])
    for (const z of [-37, -31, -12, -7, -3.8, 4.8, 11.5, 36, 42]) tree(x, z, x > 0 ? 0.78 : 1.14);
  for (const x of [28.5, 33, 38, 43]) for (const z of [-14, 14]) tree(x, z, 1.2);
  for (const x of [1, 5, 9, 28, 33, 38, 43]) for (const z of [-38, 43]) tree(x, z, 1.3);
  for (const x of [25, 45]) for (const z of [-15, 16]) tree(x === 25 ? 27 : x, z, 0.95);
  for (const x of [29, 44]) for (const z of [-7, -3.7, 5, 9]) tree(x, z, 1);
  for (const z of [-9, 9]) tree(38, z, 0.91);
  shape(cube, 0x88ad69, 37, -0.234, 0, 21.2, 0.04, 25);
  for (const z of [-11, 0, 11]) shape(cube, 0xe3c99e, 36.2, -0.17, z, 19.6, 0.1, 2);
  for (const x of [31, 40.5, 46]) shape(cube, 0xe3c99e, x, -0.173, 0, 2, 0.1, 24);
  for (const [color, y, r] of [
    [0xc3ae8f, -0.17, 1],
    [0x50999e, -0.12, 0.9],
    [0x65b4bb, -0.1, 0.76],
  ])
    shape(disk, color, 35.7, y, -5.3, 3.35 * r, 0.06, 3.96 * r);
  for (let i = 0; i < 14; i++) {
    const angle = rng() * 6.28;
    shape(disk, 0x779d49, 35.7 + Math.sin(angle) * 2.47, -0.06, -5.3 + Math.cos(angle) * 2.7, 0.18, 0.03, 0.16);
  }
  for (const z of [1.55, 9.45])
    for (const x of [33.7, 37.6]) {
      for (const dx of [-0.74, 0.74]) shape(cube, 0x294a47, x + dx, 0.08, z, 0.1, 0.55, 0.5);
      for (let i = 0; i < 3; i++) {
        shape(cube, 0xb57342, x, 0.34, z + 0.18 * (i - 1), 2.1, 0.07, 0.16);
        shape(cube, 0xb57342, x, 0.51 + 0.16 * i, z + (z < 5 ? 0.25 : -0.25), 2.1, 0.13, 0.07);
      }
    }
  for (const z of [3.4, 7.5])
    for (let i = 0; i < 30; i++) {
      const x = 32.6 + 6.2 * rng(),
        p = z + rng() * 0.8;
      shape(ball, 0x47744a, x, 0, p, 0.39, 0.35, 0.37);
      shape(ball, [0xfaad58, 0xec7680, 0xffedba][i % 3], x, 0.31, p, 0.11, 0.1, 0.11);
    }
  const geometry = mergeGeometries(pieces);
  const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true }));
  mesh.castShadow = mesh.receiveShadow = true;
  site.add(mesh);
}
