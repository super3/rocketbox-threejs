import { Vector3 } from 'three';
import { hallCenter, hallWidth } from './hallway.js';

// Five-centimetre grid, with clearances for shoulders at walls and feet at low furniture.
export function apartmentPaths(rooms) {
  const obstacles = [];
  function block(x, z, w, d, pad = 0.25) {
    obstacles.push([x - w / 2 - pad, x + w / 2 + pad, z - d / 2 - pad, z + d / 2 + pad]);
  }
  function furniture({ position: { x, z } }, w, d, pad) {
    block(x, z, w, d, pad);
  }
  for (const { offset, bed, sofa, table, kitchen, fridge, toilet, sink, shower } of rooms) {
    if (offset < 0) block(offset - 1.13, 2.51, 0.8, 0.3);
    if (offset > 0) block(offset - 3.87, -2.12, 0.47, 0.51);
    furniture(bed, 1.55, 2.32);
    furniture(sofa, offset < 0 ? 0.96 : 2.23, offset < 0 ? 2.23 : 0.96, 0.215);
    furniture(table, offset < 0 ? 0.6 : offset > 0 ? 0.82 : 1.22, offset < 0 ? 1.22 : offset > 0 ? 0.82 : 0.6, 0.2);
    furniture(kitchen, 3.76, 0.69);
    furniture(fridge, 0.83, 0.96);
    furniture(toilet, 0.79, 0.46, 0.14);
    furniture(sink, 1, 0.62);
    block(offset + -1.37, -1.97, 0.12, 1.59);
    block(offset + -3.76, 0.63, 0.42, 0.42);
    block(offset + 2.55, 0.46, 2.5, 0.12);
    block(offset + 1.36, 0.96, 0.12, 0.88);
    block(offset + 1.36, 2.53, 0.12, 0.46);
    for (const side of [-1, 1]) block(shower.position.x + side * 0.405, shower.position.z, 0.02, 1, 0.205);
  }
  const hallStart = hallCenter - hallWidth / 2 + 0.26;
  function open(x, z) {
    // Connect the three flood regions only at the entry mats.
    if (z > 2.53) {
      if (z >= hallStart) return x >= -11.8 && x <= 11.25 && z <= hallCenter + hallWidth / 2 - 0.3;
      return rooms.some(({ offset }) => Math.abs(x - offset - 0.26) < 0.42);
    }
    return (
      z >= -2.49 &&
      rooms.some(({ offset }) => x >= offset - 4 && x <= offset + 3.4) &&
      !obstacles.some(([left, right, back, front]) => x > left && x < right && z > back && z < front)
    );
  }
  // Flood from the center once, excluding inaccessible gaps behind fixtures.
  const cells = new Map();
  const key = (i, j) => i * 256 + j;
  function add(i, j) {
    const id = key(i, j);
    if (!cells.has(id) && open(i / 20, j / 20))
      cells.set(id, { i, j, p: new Vector3(i / 20, 0, j / 20), neighbors: [] });
    return cells.get(id);
  }
  add(0, 0);
  for (const cell of cells.values()) {
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const next = add(cell.i + di, cell.j + dj);
      if (next) cell.neighbors.push(next);
    }
  }
  function nearest(point) {
    let best,
      distance = Infinity;
    for (const cell of cells.values()) {
      const d = cell.p.distanceToSquared(point);
      if (d < distance) {
        distance = d;
        best = cell;
      }
    }
    return best;
  }
  function clear(a, b) {
    const count = Math.ceil(a.distanceTo(b) * 50);
    for (let i = 1; i < count; i++) {
      if (!open(a.x + ((b.x - a.x) * i) / count, a.z + ((b.z - a.z) * i) / count)) return false;
    }
    return true;
  }
  function shortestPath(from, to) {
    if (clear(from, to)) return [to];
    const start = nearest(from),
      end = nearest(to);
    const prev = new Map([[start, null]]);
    const queue = [start];
    for (const cell of queue) {
      if (cell === end) break;
      for (const next of cell.neighbors) {
        if (prev.has(next)) continue;
        prev.set(next, cell);
        queue.push(next);
      }
    }
    // Keep only bends where a straight segment would cross an obstacle.
    const route = [to];
    for (let cell = end; cell; cell = prev.get(cell)) route.push(cell.p);
    const points = [];
    let at = from;
    while (route.length) {
      let i = route.findIndex((p) => clear(at, p));
      if (i < 0) throw new Error('Unreachable apartment route');
      at = route[i];
      points.push(at);
      route.length = i;
    }
    return points;
  }
  function path(from, to) {
    const points = shortestPath(from, to);
    // Keep right on long hallway crossings. Leave the doorway approaches
    // and the exact destination alone, including short moves across the rug.
    let start = from;
    for (const [i, end] of points.entries()) {
      const dx = end.x - start.x;
      if (Math.abs(dx) > 3 && Math.min(start.z, end.z) >= hallStart) {
        const direction = Math.sign(dx);
        const lane = hallCenter + direction * 0.48;
        points.splice(i, 0, new Vector3(start.x + direction, 0, lane), new Vector3(end.x - direction, 0, lane));
        break;
      }
      start = end;
    }
    return points;
  }
  return { path, clear, snap: (p) => nearest(p).p, open };
}
