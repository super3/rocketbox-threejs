import { Group, MeshStandardMaterial } from 'three';

// Share the same panels between the exterior and cutaway views.
export function slidingDoors(parent, builder, front, width = 1.3) {
  const glass = new MeshStandardMaterial({ color: 0x86bdc7, transparent: true, opacity: 0.76, depthWrite: false });
  const panels = [-1, 1].map((side) => {
    const panel = new Group();
    panel.name = 'Sliding door';
    parent.add(panel);
    const box = builder(panel);
    const pane = box(0x86bdc7, 0, 1.29, 0, width - 0.08, 2.44, 0.04);
    pane.material = glass;
    pane.castShadow = false;
    for (const edge of [-1, 1]) {
      box(0x263d43, edge * (width / 2 - 0.025), 1.29, 0, 0.05, 2.58, 0.075);
      box(0x263d43, 0, 1.29 + edge * 1.245, 0, width, 0.09, 0.075);
    }
    box(0xf5ecd4, 0, 1.08, 0, width, 0.055, 0.055);
    box(0xf5ecd4, -side * (width / 2 - 0.14), 1.28, 0.04, 0.045, 0.55, 0.06);
    panel.position.set((side * width) / 2, 0, front);
    return panel;
  });
  let progress = 0;
  return (near, dt) => {
    progress = Math.min(1, Math.max(0, progress + dt * (near ? 2.4 : -1.6)));
    const slide = progress * progress * (3 - 2 * progress);
    panels.forEach((panel, i) => {
      panel.position.x = (i ? 1 : -1) * width * (0.5 + slide);
    });
    return progress > 0;
  };
}

export function nearEntrance(people, front, z) {
  return people.some((p) => Math.abs(p.x - front) < 2.1 && Math.abs(p.z - z) < 1.8);
}
