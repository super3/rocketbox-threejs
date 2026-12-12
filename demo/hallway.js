import * as T from 'three';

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
  const hall = box(0xb69b7c, -0.3, -0.08, 3.66, 24.6, 0.16, 1.8);
  hall.name = 'Hallway';
  box(0x385559, -0.3, 0.008, 3.67, 24.1, 0.016, 1.23);
  for (const z of [3.13, 4.21]) {
    box(0xe1ba80, -0.3, 0.018, z, 24, 0.004, 0.026);
    box(0x9caea0, -0.3, 0.018, z + 0.05, 24, 0.004, 0.012);
  }
  for (let i = -23; i <= 23; i++) {
    const diamond = box(0x516c6a, i * 0.5 - 0.3, 0.017, 3.67, 0.21, 0.004, 0.21);
    diamond.rotation.y = Math.PI / 4;
  }
  for (const { offset } of rooms) {
    // Cut down the front walls to preserve the view into each studio.
    for (const [x, w] of [
      [-2.39, 4.02],
      [2.34, 2.92],
    ]) {
      box(0xefe6d6, offset + x, 0.24, 2.76, w, 0.48, 0.12);
      box(0x936e4c, offset + x, 0.495, 2.76, w, 0.03, 0.14);
    }
    for (const side of [-1, 1]) {
      const x = offset + 0.25 + side * 0.64;
      box(0x78553d, x, 0.53, 2.76, 0.1, 1.06, 0.14);
      box(0xffda94, x, 1.11, 2.76, 0.11, 0.1, 0.15);
    }
    box(0xcfad7b, offset + 0.25, 0.008, 2.76, 1.2, 0.016, 0.16);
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
    ctx.fillText(String(102 + Math.sign(offset)), 128, 94);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const sign = new T.Mesh(new T.PlaneGeometry(0.96, 0.48), new T.MeshBasicMaterial({ map }));
    sign.rotation.x = -Math.PI / 2;
    sign.position.set(offset + 0.25, 0.023, 3.67);
    group.add(sign);
    box(0xeee7df, offset - 4.33, 0.68, 1.3, 0.14, 1.36, 2.92);
  }
  for (const x of [-12.23, 11.63]) {
    box(0x996546, x, 0.25, 3.66, 0.42, 0.5, 0.42);
    for (let i = 0; i < 10; i++) {
      const leaf = new T.Mesh(
        new T.SphereGeometry(1, 10, 8),
        new T.MeshStandardMaterial({ color: i % 2 ? 0x528766 : 0x376349 }),
      );
      leaf.scale.set(0.095, 0.38, 0.065);
      leaf.rotation.set(0, i * 2.4, 0.3 + i * 0.09, 'YXZ');
      leaf.position.set(x, 0.49, 3.66);
      leaf.translateY(0.29);
      group.add(leaf);
    }
  }
  return hall;
}
