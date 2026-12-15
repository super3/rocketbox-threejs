// Queue before approaching a shared destination. A cancelled trip must give
// up its place, even if the resident was still walking toward the entrance.
export function* takeTurn(resource, current, visit) {
  const line = (resource.line ??= []);
  const token = {};
  line.push(token);
  try {
    while (line[0] !== token && current()) yield;
    if (current()) yield* visit();
  } finally {
    line.splice(line.indexOf(token), 1);
  }
}

// Keep the path anchors (including seat and elevator marks) intact. Resolve
// passing space in building coordinates, where both apartment rows agree.
const clearance = 0.7;
export function separateWalkers(walkers, dt) {
  for (const w of walkers) {
    const sameFloor = w.floor === w.level;
    w.floor = w.level;
    w.vx = sameFloor && dt ? (w.x - w.lastX) / dt : 0;
    w.vz = sameFloor && dt ? (w.z - w.lastZ) / dt : 0;
    w.lastX = w.x;
    w.lastZ = w.z;
    const decay = sameFloor && w.mobile ? Math.exp(-4 * dt) : 0;
    w.dx = (w.dx || 0) * decay;
    w.dz = (w.dz || 0) * decay;
    if ((w.dx || w.dz) && !w.open(w.x + w.dx, w.z + w.dz)) w.dx = w.dz = 0;
  }
  for (let pass = 0; pass < 3; pass++)
    for (let i = 0; i < walkers.length; i++) {
      const a = walkers[i];
      for (let j = 0; j < i; j++) {
        const b = walkers[j];
        if (a.level !== b.level || (!a.mobile && !b.mobile)) continue;
        let x = a.x + a.dx - b.x - b.dx,
          z = a.z + a.dz - b.z - b.dz;
        if (x * x + z * z > 3.24) continue;
        // Predict a crossing and start stepping aside before shoulders touch.
        const vx = a.vx - b.vx,
          vz = a.vz - b.vz;
        const speed2 = vx * vx + vz * vz;
        const t = pass === 0 && speed2 > 0.01 ? Math.min(0.55, Math.max(0, -(x * vx + z * vz) / speed2)) : 0;
        x += vx * t;
        z += vz * t;
        const distance = Math.hypot(x, z);
        if (distance >= clearance) continue;
        if (distance < 0.001) {
          x = speed2 ? vz : 1;
          z = -vx;
        }
        const angle = Math.atan2(z, x);
        const gap = (clearance - distance) * (t > 0 ? Math.min(1, dt * 7) : 1);
        const first = shift(a, angle, b.mobile ? gap / 2 : gap);
        const second = shift(b, angle + Math.PI, gap - first);
        if (first + second < gap - 0.001) shift(a, angle, gap - first - second);
      }
    }
}
function shift(w, angle, gap) {
  if (!w.mobile || gap < 0.001) return 0;
  for (const turn of [0, 0.65, -0.65, 1.1, -1.1, 1.45, -1.45]) {
    const dx = w.dx + Math.cos(angle + turn) * gap,
      dz = w.dz + Math.sin(angle + turn) * gap;
    if (Math.hypot(dx, dz) > 0.85 || !w.open(w.x + dx, w.z + dz) || !w.open(w.x + dx / 2, w.z + dz / 2)) continue;
    w.dx = dx;
    w.dz = dz;
    return gap * Math.cos(turn);
  }
  return 0;
}
