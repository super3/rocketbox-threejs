import * as T from 'three';

export const hallWidth = 2.8;
export const hallCenter = 2.76 + hallWidth / 2;

export function hallway(scene, rooms) {
  const group = new T.Group();
  scene.add(group);
  const box = (color, x, y, z, w, h, d) => {
    const part = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color }));
    part.position.set(x, y, z);
    part.receiveShadow = true;
    group.add(part);
    return part;
  };
  const hall = box(0xb69b7c, -0.3, -0.08, hallCenter, 24.6, 0.16, hallWidth);
  hall.name = 'Hallway';
  const ground = rooms[0].unit < 200;
  const width = ground ? 21.2 : 24.1;
  const mid = ground ? (rooms[0].unit === 101 ? -1.75 : 1.15) : -0.3;
  // The runner and its trim share the floor's depth, even at street-scale zoom.
  const carpet = document.createElement('canvas');
  carpet.width = 2460;
  carpet.height = Math.round(hallWidth * 100);
  const paint = carpet.getContext('2d');
  paint.scale(100, 100);
  paint.translate(12.6, hallWidth / 2);
  paint.fillStyle = '#b69b7c';
  paint.fillRect(-12.6, -hallWidth / 2, 24.6, hallWidth);
  const left = mid - width / 2;
  paint.fillStyle = '#385559';
  paint.fillRect(left, 0.28 - hallWidth / 2, width, hallWidth - 0.56);
  for (const z of [-1, 1]) {
    paint.fillStyle = '#e1ba80';
    paint.fillRect(left, z - 0.013, width, 0.026);
    paint.fillStyle = '#9caea0';
    paint.fillRect(left, z + 0.044, width, 0.012);
  }
  paint.fillStyle = '#516c6a';
  for (let i = -23; i <= 23; i++) {
    const x = i * 0.5 - 0.3;
    if (Math.abs(x - mid) > width / 2 - 0.16) continue;
    paint.save();
    paint.translate(x, 0);
    paint.rotate(Math.PI / 4);
    paint.fillRect(-0.105, -0.105, 0.21, 0.21);
    paint.restore();
  }
  const map = new T.CanvasTexture(carpet);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const edge = hall.material;
  hall.material = [edge, edge, new T.MeshStandardMaterial({ map }), edge, edge, edge];
  for (const { offset, unit } of rooms) {
    // Trace the cutaway front wall at floor level, leaving the entry flush.
    box(0xefe6d6, offset - 2.32, 0.02, 2.76, 3.88, 0.04, 0.12);
    box(0xefe6d6, offset + 2.34, 0.02, 2.76, 2.92, 0.04, 0.12);
    box(0xcfad7b, offset + 0.25, 0.008, 2.76, 1.26, 0.016, 0.18);
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#253c40';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#e7c88e';
    ctx.lineWidth = 5;
    ctx.strokeRect(6, 6, 244, 116);
    ctx.fillStyle = '#fff1ce';
    ctx.font = 'bold 84px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(unit), 128, 94);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const sign = new T.Mesh(new T.PlaneGeometry(0.96, 0.48), new T.MeshBasicMaterial({ map }));
    sign.name = 'Unit number';
    sign.rotation.x = -Math.PI / 2;
    sign.position.set(offset + 0.25, 0.023, hallCenter);
    group.add(sign);
  }
  for (const x of [-12.23, 11.63]) {
    if (ground && (rooms[0].unit === 101 ? x > 0 : x < 0)) continue;
    box(0x996546, x, 0.25, hallCenter, 0.42, 0.5, 0.42);
    for (let i = 0; i < 10; i++) {
      const leaf = new T.Mesh(
        new T.SphereGeometry(1, 10, 8),
        new T.MeshStandardMaterial({ color: i % 2 ? 0x528766 : 0x376349 }),
      );
      leaf.scale.set(0.095, 0.38, 0.065);
      leaf.rotation.set(0, i * 2.4, 0.3 + i * 0.09, 'YXZ');
      leaf.position.set(x, 0.49, hallCenter);
      leaf.translateY(0.29);
      group.add(leaf);
    }
  }
  return hall;
}
