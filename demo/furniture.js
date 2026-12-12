import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function furnish(scene, { offset, layout, hue, unit }) {
  const left = layout < 0,
    right = layout > 0;
  const items = new T.Group();
  scene.add(items);
  const palette = left
    ? {
        0xa06540: 0x75452e,
        0xc38d60: 0x996742,
        0x608c80: 0x435e79,
        0x577e74: 0x415774,
        0x99412d: 0x223753,
        0xad5038: 0x324967,
        0xbd5839: 0x355473,
        0xcf6946: 0x49698a,
        0xc66040: 0x425f80,
        0x477678: 0x435671,
        0x78a6a1: 0x92a9be,
        0x80a7a4: 0x8498b1,
        0xece2cd: 0xd6ae7d,
        0xf3eadb: 0xe7dfd4,
      }
    : right
      ? {
          0xa06540: 0xbf916a,
          0xc38d60: 0xe6b88f,
          0x608c80: 0xb56e60,
          0x577e74: 0x96544a,
          0x99412d: 0x49674b,
          0xad5038: 0x66816a,
          0xbd5839: 0x769374,
          0xcf6946: 0x8ba886,
          0xc66040: 0x819b78,
          0x477678: 0xaa5969,
          0x78a6a1: 0xe6a2a0,
          0x80a7a4: 0xc39986,
          0xece2cd: 0xf2d9c8,
          0xeab45f: 0xe28a75,
        }
      : {};

  if (hue !== undefined) {
    const accent = (s, l, shift = 0) => new T.Color().setHSL(hue + shift, s, l, T.SRGBColorSpace);
    [0x99412d, 0xad5038, 0xbd5839, 0xcf6946, 0xc66040].forEach((color, i) => {
      palette[color] = accent(0.36, 0.32 + 0.055 * i);
    });
    palette[0x78a6a1] = accent(0.42, 0.7, 0.4);
    palette[0x577e74] = accent(0.25, 0.4, 0.12);
    palette[0x80a7a4] = accent(0.22, 0.72, 0.12);
    palette[0xece2cd] = accent(0.32, 0.84, 0.45);
    palette[0xeab45f] = accent(0.7, 0.62, 0.5);
  }

  const wood = 0xa06540,
    trim = 0x603d2e,
    porcelain = 0xffffff,
    brass = 0xd59a55;
  const steel = new T.MeshStandardMaterial({ color: 0xa6b2bd, roughness: 0.22, metalness: 0.38 });
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 128;
  const ctx = shadowCanvas.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, '#24191299');
  gradient.addColorStop(1, '#24191200');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const shadow = new T.MeshBasicMaterial({
    map: new T.CanvasTexture(shadowCanvas),
    transparent: true,
    depthWrite: false,
  });
  function place(name, x, z, angle, width, depth) {
    const group = new T.Group();
    group.name = name;
    group.position.set(x, 0, z);
    group.rotation.y = angle;
    const contact = new T.Mesh(new T.PlaneGeometry(width * 1.65, depth * 1.65), shadow);
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = 0.002;
    group.add(contact);
    items.add(group);
    return group;
  }
  function mesh(parent, geometry, finish, x, y, z) {
    const obj = new T.Mesh(
      geometry,
      finish.isMaterial ? finish : new T.MeshStandardMaterial({ color: palette[finish] ?? finish }),
    );
    obj.position.set(x, y, z);
    obj.castShadow = obj.receiveShadow = true;
    parent.add(obj);
    return obj;
  }
  function box(parent, color, w, h, d, x, y, z, radius = 0.018) {
    return mesh(parent, new RoundedBoxGeometry(w, h, d, 3, radius), color, x, y, z);
  }
  function pipe(parent, color, points, radius) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    mesh(parent, new T.TubeGeometry(path, 32, radius, 12), color, 0, 0, 0);
  }
  function legs(parent, x, z) {
    for (const a of [-x, x])
      for (const b of [-z, z]) {
        mesh(parent, new T.CylinderGeometry(0.045, 0.03, 0.18), trim, a, 0.09, b);
      }
  }

  const bed = place('Bed', -2.87, -1.52, 0, 1.62, 2.2);
  bed.scale.set(0.93, 0.93, 1.04);
  legs(bed, 0.69, 0.89);
  box(bed, wood, 1.65, 0.21, 2.16, 0, 0.25, 0);
  box(bed, wood, 1.67, 1, 0.1, 0, 0.57, -1.06, 0.045);
  box(bed, 0xe6c5a2, 1.54, 0.55, 0.08, 0, 0.73, -1, 0.04);
  box(bed, 0xfff7e7, 1.57, 0.24, 2.02, 0, 0.46, 0, 0.08);
  for (const x of [-0.38, 0.38]) box(bed, 0xfff9ef, 0.73, 0.21, 0.46, x, 0.67, -0.71, 0.105).rotation.x = 0.24;
  box(bed, 0x477678, 1.63, 0.22, 1.53, 0, 0.56, 0.3, 0.1);
  box(bed, 0x78a6a1, 1.65, 0.125, 0.29, 0, 0.665, -0.32, 0.06);

  // A softly rippled silk runner wraps over both sides of the duvet.
  const silk = new T.PlaneGeometry(2.16, 0.44, 100, 40);
  const pos = silk.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getY(i);
    const edge = Math.max(0, Math.abs(x) - 0.73);
    const arc = Math.min(Math.PI / 2, edge / 0.1);
    const ripple = 0.009 * Math.sin(43 * z + 3 * x) + 0.005 * Math.sin(72 * z - 5 * x);
    pos.setXYZ(
      i,
      Math.sign(x) * (Math.min(0.73, Math.abs(x)) + (0.1 + ripple) * Math.sin(arc)),
      (0.1 + ripple) * Math.cos(arc) - Math.max(0, edge - Math.PI * 0.05),
      z,
    );
  }
  silk.computeVertexNormals();
  mesh(
    bed,
    silk,
    new T.MeshPhysicalMaterial({
      color: 0xda9145,
      sheen: 1,
      sheenColor: 0xffdd94,
      roughness: 0.38,
      side: T.DoubleSide,
    }),
    0,
    0.59,
    0.63,
  );

  const sofa = place('Couch', -2.29, 0.9, 0, 2.2, 0.96);
  if (left) {
    sofa.position.set(-3.61, 0, 1.32);
    sofa.rotation.y = Math.PI / 2;
  }
  if (right) {
    sofa.position.set(-2.27, 0, 2.17);
    sofa.rotation.y = Math.PI;
  }
  legs(sofa, 0.94, 0.35);
  box(sofa, 0x99412d, 2.18, 0.24, 0.94, 0, 0.255, 0, 0.07);
  box(sofa, 0xad5038, 2.18, 0.67, 0.23, 0, 0.55, -0.37, 0.09);
  for (const s of [-1, 1]) {
    box(sofa, 0xbd5839, 0.23, 0.55, 0.95, s * 1, 0.44, 0, 0.09);
    box(sofa, 0xcf6946, 0.885, 0.195, 0.72, s * 0.445, 0.415, 0.11, 0.08);
    box(sofa, 0xc66040, 0.89, 0.59, 0.24, s * 0.445, 0.715, -0.23, 0.11).rotation.x = -0.16;
    const cushion = box(sofa, s < 0 ? 0xf4d7aa : 0xeab45f, 0.39, 0.39, 0.17, s * 0.71, 0.695, 0, 0.085);
    cushion.rotation.set(-0.25, -s * 0.28, -s * 0.25);
  }

  const fridge = place('Fridge', 2.97, -2.32, 0, 0.82, 0.78);
  const enamel = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  box(fridge, 0x384443, 0.75, 0.12, 0.67, 0, 0.06, 0);
  box(fridge, enamel, 0.83, 1.82, 0.09, 0, 0.98, -0.345);
  for (const x of [-0.38, 0.38]) box(fridge, enamel, 0.07, 1.82, 0.68, x, 0.98, -0.05);
  box(fridge, enamel, 0.78, 0.64, 0.67, 0, 1.57, -0.05);
  for (const y of [0.14, 0.49, 0.84, 1.24]) box(fridge, 0xe6efe9, 0.71, 0.045, 0.58, 0, y, 0);
  for (const x of [-0.22, 0, 0.22]) {
    box(fridge, 0xfdf1cd, 0.135, 0.22, 0.16, x, 0.63, 0.1);
    box(fridge, 0x43829b, 0.135, 0.04, 0.16, x, 0.76, 0.1);
    if (x > 0) mesh(fridge, new T.SphereGeometry(0.079, 16, 12), 0xdb613e, x, 0.94, 0.14);
    box(fridge, 0x83af62, 0.18, 0.12, 0.28, x, 0.23, 0.02);
  }
  const door = new T.Group();
  door.position.set(0.41, 0, 0.35);
  fridge.add(door);
  const panel = new T.Group();
  panel.position.copy(door.position).negate();
  door.add(panel);
  for (const [h, y, handle] of [
    [1.205, 0.68, 1.09],
    [0.58, 1.59, 1.45],
  ]) {
    const parent = y < 1 ? panel : fridge;
    box(parent, enamel, 0.83, h, 0.15, 0, y, 0.36, 0.065);
    pipe(
      parent,
      steel,
      [
        [-0.29, handle - 0.105, 0.42],
        [-0.29, handle - 0.08, 0.5],
        [-0.29, handle + 0.08, 0.5],
        [-0.29, handle + 0.105, 0.42],
      ],
      0.019,
    );
  }
  box(fridge, steel, 0.17, 0.045, 0.02, 0.19, 1.71, 0.436);

  // Turn a cross-section around the vertical axis for hollow ceramic fittings.
  function ceramic(parent, profile, y, z, depth) {
    const shape = new T.LatheGeometry(
      profile.map((p) => new T.Vector2(...p)),
      64,
    );
    const part = mesh(
      parent,
      shape,
      new T.MeshStandardMaterial({ color: porcelain, roughness: 0.25, side: T.DoubleSide }),
      0,
      y,
      z,
    );
    part.scale.z = depth;
  }
  const sink = place('Sink', 2.02, 0.86, 0, 0.97, 0.57);
  legs(sink, 0.39, 0.2);
  box(sink, wood, 0.94, 0.62, 0.55, 0, 0.45, 0);
  for (const y of [0.32, 0.61]) {
    box(sink, 0xc48c5f, 0.91, 0.275, 0.04, 0, y, 0.28);
    box(sink, brass, 0.27, 0.025, 0.05, 0, y + 0.065, 0.32);
  }
  box(sink, 0xf5efe5, 1, 0.06, 0.62, 0, 0.79, 0);
  ceramic(
    sink,
    [
      [0, 0],
      [0.16, 0],
      [0.24, 0.04],
      [0.29, 0.14],
      [0.27, 0.14],
      [0.215, 0.06],
      [0.12, 0.025],
      [0, 0.025],
    ],
    0.82,
    0.05,
    0.75,
  );
  mesh(sink, new T.CylinderGeometry(0.034, 0.034, 0.01), steel, 0, 0.847, 0.05);
  pipe(
    sink,
    steel,
    [
      [0, 0.82, -0.22],
      [0, 1.07, -0.22],
      [0, 1.12, -0.13],
      [0, 1.065, -0.04],
    ],
    0.019,
  );
  for (const x of [-0.13, 0.13]) box(sink, steel, 0.05, 0.09, 0.05, x, 0.86, -0.21);

  // A skirted WC. The cistern rests on the rear bridge, and the porcelain
  // rolls continuously from the outside of the bowl to the water line.
  const toilet = place('Toilet', 3.25, 2.39, -Math.PI / 2, 0.48, 0.78);
  box(toilet, porcelain, 0.275, 0.38, 0.255, 0, 0.19, -0.235, 0.055);
  box(toilet, porcelain, 0.35, 0.09, 0.264, 0, 0.355, -0.238, 0.045);
  box(toilet, porcelain, 0.415, 0.365, 0.175, 0, 0.565, -0.295, 0.042);
  box(toilet, 0xd6dcdf, 0.414, 0.01, 0.173, 0, 0.741, -0.295);
  box(toilet, porcelain, 0.426, 0.041, 0.19, 0, 0.762, -0.295, 0.016);
  mesh(toilet, new T.CylinderGeometry(0.034, 0.034, 0.008, 32), steel, 0, 0.785, -0.295);
  ceramic(
    toilet,
    [
      [0, 0],
      [0.158, 0],
      [0.16, 0.023],
      [0.145, 0.065],
      [0.141, 0.148],
      [0.147, 0.19],
      [0.175, 0.236],
      [0.193, 0.277],
      [0.202, 0.34],
      [0.202, 0.386],
      [0.197, 0.396],
      [0.151, 0.396],
      [0.144, 0.385],
      [0.139, 0.326],
      [0.118, 0.275],
      [0.087, 0.238],
      [0, 0.238],
    ],
    0,
    0.083,
    1.29,
  );
  mesh(toilet, new T.CylinderGeometry(0.12, 0.12, 0.004, 48), 0x9dc5cf, 0, 0.275, 0.083).scale.z = 1.29;
  ceramic(
    toilet,
    [
      [0.142, 0],
      [0.19, 0],
      [0.199, 0.008],
      [0.199, 0.023],
      [0.191, 0.03],
      [0.145, 0.03],
      [0.136, 0.024],
      [0.136, 0.006],
      [0.142, 0],
    ],
    0.404,
    0.083,
    1.29,
  );
  for (const x of [-0.087, 0.087]) box(toilet, steel, 0.043, 0.041, 0.08, x, 0.413, -0.15);
  // Oval lid hinged upright against the tank.
  const lid = mesh(toilet, new T.SphereGeometry(1, 48, 32), porcelain, 0, 0.65, -0.164);
  lid.scale.set(0.19, 0.242, 0.018);
  lid.rotation.x = -0.09;

  const plaster = 0xf3eadb,
    oak = 0xc38d60,
    green = 0x577e74;
  // Cutaway apartment shell. The exposed edges end flush with the floor.
  const shell = new T.Group();
  items.add(shell);
  function slab(color, w, h, d, x, y, z) {
    const part = mesh(shell, new T.BoxGeometry(w, h, d), color, x, y, z);
    part.castShadow = false;
    return part;
  }
  // Draw joints in the floor texture to avoid overlapping surfaces at shallow angles.
  const boards = document.createElement('canvas');
  boards.width = 820;
  boards.height = 566;
  const paint = boards.getContext('2d');
  paint.scale(0.4, 0.4);
  paint.fillStyle = hue === undefined ? '#d0c1ad' : hue < 0.5 ? '#c7ae92' : '#e0d3bd';
  paint.fillRect(0, 0, 2050, 1415);
  paint.fillStyle = '#b19e89';
  for (let row = 0; row < 23; row++) {
    const y = 35 + row * 60;
    paint.fillRect(0, y, 2050, 2);
    for (let x = 125 + (row % 3) * 150; x < 2050; x += 450) paint.fillRect(x, y, 1, 60);
  }
  const map = new T.CanvasTexture(boards);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const thickness = 0.16;
  const edge = new T.MeshStandardMaterial({ color: 0x9e8269 });
  const surface = new T.MeshStandardMaterial({ map });
  // BoxGeometry's third face is the top. Keep it level with the furniture.
  const floor = new T.Mesh(new T.BoxGeometry(8.2, thickness, 5.66), [edge, edge, surface, edge, edge, edge]);
  floor.position.set(-0.3, -thickness / 2, -0.07);
  floor.receiveShadow = true;
  floor.name = 'Apartment floor';
  shell.add(floor);
  floor.castShadow = false;
  slab(plaster, 8.2, 2.45, 0.14, -0.3, 1.225, -2.83);
  slab(plaster, 0.14, 2.45, 5.52, -4.33, 1.225, 0);
  // The last studio has no neighboring wall to close its kitchen side.
  if (offset > 0) slab(plaster, 0.14, 2.45, 3.16, 3.73, 1.225, -1.18);
  // The rear facade is exterior. Side walls are shared between units.
  slab(wood, 1.7, 1.13, 0.07, 1.56, 1.72, -2.71);
  for (const x of [1.16, 1.96]) slab(new T.MeshBasicMaterial({ color: 0xc6e9fa }), 0.75, 1, 0.025, x, 1.72, -2.66);
  slab(oak, 1.78, 0.06, 0.23, 1.56, 1.15, -2.62);
  slab(0x936749, 0.85, 0.013, 0.5, 0.26, 0.007, 2.31);
  // Full-height bathroom perimeter with a 90 cm opening onto the hall.
  const wallHeight = 2.24;
  const tile = 0x80a7a4;
  slab(tile, 2.5, wallHeight, 0.12, 2.55, wallHeight / 2, 0.46);
  slab(tile, 0.12, wallHeight, 0.88, 1.36, wallHeight / 2, 0.96);
  slab(tile, 0.12, wallHeight, 0.46, 1.36, wallHeight / 2, 2.53);
  slab(tile, 0.12, 0.18, 0.9, 1.36, wallHeight - 0.09, 1.85);
  if (offset > 0) slab(plaster, 0.14, 2.45 - wallHeight, 2.36, 3.73, (2.45 + wallHeight) / 2, 1.58);
  slab(tile, 0.14, wallHeight, 2.24, 3.73, wallHeight / 2, 1.64);
  slab(0xe6ece7, 2.38, 0.01, 2.24, 2.61, 0.005, 1.64);
  for (let i = 1; i < 8; i++) {
    const x = 1.42 + i * 0.28;
    slab(0xb2c9c4, 0.008, 0.003, 2.24, x, 0.011, 1.64);
    slab(0xb2c9c4, 2.38, 0.003, 0.008, 2.61, 0.011, 0.52 + i * 0.28);
    slab(0xa3c3bf, 0.007, 2.24, 0.005, x, 1.12, 0.522);
    slab(0xa3c3bf, 2.24, 0.007, 0.005, 2.54, i * 0.28, 0.522);
  }
  toilet.position.y = sink.position.y = 0.012;
  toilet.scale.y = 1.14;
  for (const [r, z, color] of [
    [0.386, 0.55, brass],
    [0.36, 0.566, 0xc5d9e2],
  ]) {
    mesh(shell, new T.CylinderGeometry(r, r, 0.026, 64), color, 2.02, 1.53, z).rotation.x = Math.PI / 2;
  }
  for (let i = 1; i < 8; i++) {
    slab(0xa3c3bf, 0.005, 0.007, 2.24, 3.657, i * 0.28, 1.64);
    slab(0xa3c3bf, 0.005, wallHeight, 0.007, 3.657, wallHeight / 2, 0.52 + i * 0.28);
  }
  pipe(
    toilet,
    brass,
    [
      [-0.44, 0.61, -0.408],
      [-0.44, 0.61, -0.28],
      [-0.27, 0.61, -0.28],
    ],
    0.012,
  );
  mesh(toilet, new T.CylinderGeometry(0.06, 0.06, 0.115, 32), porcelain, -0.35, 0.61, -0.28).rotation.z = Math.PI / 2;

  // The mixer mounts to the back wall, with entry from the bath mat.
  const shower = new T.Group();
  shower.name = 'Shower';
  shower.position.set(3.22, 0.012, 1.02);
  shower.rotation.y = Math.PI / 2;
  // Center the bath mat on the open end, 5 cm beyond the tray.
  box(shower, green, 0.36, 0.016, 0.72, -0.73, 0.009, 0);
  items.add(shower);
  const graphite = 0x344549;
  box(shower, porcelain, 1, 0.058, 0.84, 0, 0.03, 0);
  box(shower, 0xdde8e7, 0.93, 0.01, 0.765, 0, 0.059, 0);
  box(shower, graphite, 0.06, 0.006, 0.52, 0.31, 0.065, 0);
  for (let i = -3; i <= 3; i++) box(shower, steel, 0.055, 0.004, 0.008, 0.31, 0.069, i * 0.07);

  box(shower, graphite, 0.07, 0.07, 0.32, 0.395, 1.02, 0);
  for (const z of [-0.115, 0.115]) {
    box(shower, steel, 0.1, 0.035, 0.038, 0.44, 1.02, z);
    mesh(shower, new T.CylinderGeometry(0.041, 0.041, 0.048, 24), brass, 0.395, 1.02, z).rotation.x = Math.PI / 2;
  }
  box(shower, graphite, 0.035, 1.09, 0.035, 0.395, 1.59, 0);
  box(shower, graphite, 0.11, 0.034, 0.034, 0.445, 1.88, 0);
  box(shower, graphite, 0.45, 0.035, 0.035, 0.19, 2.126, 0);
  box(shower, graphite, 0.036, 0.11, 0.036, -0.02, 2.077, 0);
  mesh(shower, new T.CylinderGeometry(0.153, 0.153, 0.035, 48), graphite, -0.02, 2.02, 0);
  mesh(shower, new T.CylinderGeometry(0.141, 0.141, 0.01, 48), steel, -0.02, 2, 0);
  const glass = new T.MeshBasicMaterial({
    color: 0x9ed9de,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    side: T.DoubleSide,
  });
  for (const z of [-0.405, 0.405]) {
    const pane = mesh(shower, new T.PlaneGeometry(0.97, 1.93), glass, 0, 1.03, z);
    pane.castShadow = false;
    box(shower, graphite, 0.984, 0.018, 0.019, 0, 2, z);
    box(shower, graphite, 0.984, 0.018, 0.019, 0, 0.069, z);
    box(shower, graphite, 0.016, 1.94, 0.016, -0.483, 1.035, z);
  }

  // One continuous kitchen run with a worktop between hob and sink.
  const kitchen = place('Kitchen', 0.65, -2.41, 0, 3.7, 0.65);
  box(kitchen, trim, 3.65, 0.15, 0.55, 0, 0.075, 0);
  box(kitchen, green, 3.7, 0.77, 0.6, 0, 0.485, 0);
  box(kitchen, 0xfff8e9, 3.76, 0.06, 0.69, 0, 0.89, 0);
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.615;
    box(kitchen, 0x608c80, 0.603, 0.733, 0.045, x, 0.479, 0.31, 0.01);
    box(kitchen, brass, 0.19, 0.018, 0.035, x, 0.745, 0.346);
    if (i >= 3) continue;
    box(kitchen, plaster, 0.606, 0.61, 0.32, x, 1.91, -0.17);
    box(kitchen, brass, 0.13, 0.016, 0.033, x, 1.67, 0.005);
  }
  const stove = new T.Group();
  stove.name = 'Stove';
  stove.position.set(-1.25, 0, 0);
  kitchen.add(stove);
  box(stove, 0x262a30, 0.68, 0.02, 0.5, 0, 0.931, 0);
  for (const x of [-0.16, 0.16])
    for (const z of [-0.115, 0.115])
      mesh(stove, new T.TorusGeometry(0.093, 0.006, 8, 40), 0x999999, x, 0.944, z).rotation.x = Math.PI / 2;

  const pan = new T.Group();
  stove.add(pan);
  pan.position.set(0.16, 0.95, 0.115);
  pan.visible = false;
  mesh(
    pan,
    new T.TorusGeometry(0.133, 0.009, 8, 48),
    new T.MeshBasicMaterial({ color: 0xff5127 }),
    0,
    0,
    0,
  ).rotation.x = Math.PI / 2;
  mesh(pan, new T.CylinderGeometry(0.132, 0.12, 0.017, 48), graphite, 0, 0.014, 0);
  mesh(
    pan,
    new T.CylinderGeometry(0.146, 0.131, 0.04, 48, 1, true),
    new T.MeshStandardMaterial({ color: 0x394049, side: T.DoubleSide }),
    0,
    0.039,
    0,
  );
  box(pan, graphite, 0.26, 0.028, 0.042, -0.252, 0.045, 0);
  const spatula = new T.Group();
  pan.add(spatula);
  box(spatula, steel, 0.067, 0.006, 0.09, 0, 0, 0);
  box(spatula, wood, 0.027, 0.022, 0.23, 0, 0, 0.145);
  const steam = Array.from({ length: 8 }, () =>
    mesh(
      pan,
      new T.SphereGeometry(1, 10, 8),
      new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }),
      0,
      0,
      0,
    ),
  );
  pan.traverse((obj) => {
    obj.raycast = () => {};
  });
  box(kitchen, steel, 0.72, 0.024, 0.43, 0.99, 0.932, 0);
  box(kitchen, 0x536266, 0.63, 0.012, 0.35, 0.99, 0.943, 0);
  pipe(
    kitchen,
    steel,
    [
      [0.99, 0.92, -0.25],
      [0.99, 1.19, -0.25],
      [0.99, 1.24, -0.13],
      [0.99, 1.16, -0.045],
    ],
    0.018,
  );
  box(kitchen, oak, 0.49, 0.03, 0.31, -0.21, 0.936, 0.03, 0.015);

  // Sleeping nook with a slatted screen and a framed landscape.
  for (let i = 0; i < 11; i++) box(shell, oak, 0.085, 2.24, 0.06, -1.37, 1.12, -2.7 + i * 0.146, 0.008);
  box(shell, wood, 0.12, 0.06, 1.59, -1.37, 2.25, -1.97);
  box(shell, wood, 1.25, 0.83, 0.05, -2.86, 1.68, -2.72);
  slab(0xffe7c5, 1.18, 0.76, 0.02, -2.86, 1.68, -2.68);
  mesh(shell, new T.CircleGeometry(0.16, 48), 0xd77243, -2.69, 1.78, -2.664);
  for (const [x, y, w, h, c] of [
    [-3.05, 1.3, 0.39, 0.32, green],
    [-2.67, 1.3, 0.39, 0.24, 0x34575a],
  ]) {
    const hill = mesh(shell, new T.CircleGeometry(1, 48, 0, Math.PI), c, x, y, c === green ? -2.65 : -2.64);
    hill.scale.set(w, h, 1);
  }
  // Living room rug, coffee table and reading light.
  box(shell, 0xece2cd, 3.05, 0.018, 2.02, -2.24, 0.011, 1.65);
  for (const z of [0.8, 0.86, 2.44, 2.5]) slab(0x85665a, 2.98, 0.004, 0.024, -2.24, 0.022, z);
  const table = place('Coffee table', -2.26, 2.24, 0, 1.14, 0.61);
  if (left) {
    table.position.set(-2.21, 0, 1.32);
    table.rotation.y = Math.PI / 2;
    box(table, trim, 0.95, 0.3, 0.51, 0, 0.19, 0);
    box(table, oak, 1.14, 0.06, 0.59, 0, 0.37, 0);
    for (const x of [-0.25, 0.25]) box(table, brass, 0.14, 0.018, 0.03, x, 0.2, 0.26);
    // Low bookcase beside the entry.
    for (const x of [-1.51, -0.75]) box(shell, wood, 0.04, 0.84, 0.28, x, 0.42, 2.51);
    for (const y of [0.05, 0.44, 0.84]) box(shell, oak, 0.8, 0.04, 0.3, -1.13, y, 2.51);
    for (let i = 0; i < 9; i++)
      box(
        shell,
        [green, 0xcb7753, 0xefe2ba][i % 3],
        0.064,
        0.25 + 0.045 * (i % 3),
        0.19,
        -1.43 + i * 0.07,
        0.595 + 0.0225 * (i % 3),
        2.51,
      );
  } else if (right) {
    table.position.set(-2.27, 0, 0.81);
    mesh(table, new T.CylinderGeometry(0.235, 0.28, 0.38, 36), oak, 0, 0.19, 0);
    mesh(table, new T.CylinderGeometry(0.41, 0.41, 0.055, 48), 0xfff4e3, 0, 0.39, 0);
    box(shell, oak, 0.47, 0.5, 0.51, -3.87, 0.25, -2.12);
    mesh(shell, new T.CylinderGeometry(0.045, 0.08, 0.24), brass, -3.87, 0.62, -2.12);
    mesh(shell, new T.CylinderGeometry(0.11, 0.17, 0.19), 0xffe1a2, -3.87, 0.81, -2.12);
  } else {
    for (const x of [-0.39, 0.39]) box(table, trim, 0.08, 0.34, 0.38, x, 0.19, 0);
    box(table, oak, 1.22, 0.07, 0.6, 0, 0.39, 0, 0.035);
  }
  box(table, 0x34575a, 0.265, 0.045, 0.19, -0.26, 0.45, 0).rotation.y = 0.18;
  box(table, 0xf5deb3, 0.21, 0.036, 0.15, -0.25, 0.49, 0).rotation.y = -0.13;
  if (!left) {
    mesh(shell, new T.CylinderGeometry(0.17, 0.18, 0.045), trim, -3.76, 0.023, 0.63);
    mesh(shell, new T.CylinderGeometry(0.019, 0.019, 1.52), brass, -3.76, 0.76, 0.63);
    mesh(shell, new T.CylinderGeometry(0.17, 0.26, 0.34, 40), 0xffe1a2, -3.76, 1.54, 0.63);
  }
  for (const child of items.children) child.position.x += offset;
  const plate = new T.Group();
  plate.name = 'Dinner plate';
  scene.add(plate);
  mesh(plate, new T.CylinderGeometry(0.154, 0.123, 0.016, 48), porcelain, 0, 0, 0);
  mesh(plate, new T.TorusGeometry(0.144, 0.009, 10, 48), 0xeff6f5, 0, 0.008, 0).rotation.x = Math.PI / 2;
  mesh(plate, new T.TorusGeometry(0.128, 0.002, 8, 48), green, 0, 0.009, 0).rotation.x = Math.PI / 2;
  const sandwich = new T.Group();
  sandwich.name = 'Sandwich';
  scene.add(sandwich);
  sandwich.visible = false;
  for (const [i, color] of [0xeab16a, 0x65a443, 0xd34c32, 0xffcd52, 0xf4c481].entries()) {
    box(sandwich, color, 0.15, i === 0 || i === 4 ? 0.025 : 0.015, 0.138, 0, i * 0.019, 0, 0.008).rotation.y =
      i % 2 ? 0.16 : 0;
  }
  const phone = new T.Group();
  phone.name = 'Phone';
  phone.visible = false;
  scene.add(phone);
  box(phone, 0x233040, 0.074, 0.152, 0.011, 0, 0, 0, 0.006);
  box(phone, new T.MeshBasicMaterial({ color: 0x97d5ff }), 0.067, 0.14, 0.002, 0, 0, -0.007);
  for (let i = 0; i < 4; i++)
    box(phone, i % 2 ? 0x26846c : 0xffffff, 0.048, 0.019, 0.002, i % 2 ? 0.009 : -0.009, 0.046 - i * 0.031, -0.009);
  for (const y of [0.043, 0.064]) box(phone, 0x071421, 0.016, 0.016, 0.004, 0.025, y, 0.008);
  return {
    plate,
    offset, layout, unit,
    floor,
    stove,
    pan,
    spatula,
    steam,
    phone,
    door,
    sandwich,
    bed,
    sofa,
    sink,
    toilet,
    kitchen,
    fridge,
    shower,
    table,
  };
}
