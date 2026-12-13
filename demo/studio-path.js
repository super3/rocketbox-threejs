import { center, opposite } from './building.js';
import { Vector3 } from 'three';
import { hallCenter, hallWidth } from './hallway.js';

// Five-centimetre grid, with clearances for shoulders at walls and feet at low furniture.
function rowAccess(rooms) {
  const obstacles = [];
  function block(x, z, w, d, pad = 0.25) {
    obstacles.push([x - w / 2 - pad, x + w / 2 + pad, z - d / 2 - pad, z + d / 2 + pad]);
  }
  function furniture({ position: { x, z } }, w, d, pad) {
    block(x, z, w, d, pad);
  }
  for (const { offset, layout = Math.sign(offset), bed, sofa, table, kitchen, fridge, toilet, sink, shower } of rooms) {
    if (layout < 0) block(offset - 1.13, 2.51, 0.8, 0.3);
    if (layout > 0) block(offset - 3.87, -2.12, 0.47, 0.51);
    furniture(bed, 1.55, 2.32);
    furniture(sofa, layout < 0 ? 0.96 : 2.23, layout < 0 ? 2.23 : 0.96, 0.215);
    furniture(table, layout < 0 ? 0.6 : layout > 0 ? 0.82 : 1.22, layout < 0 ? 1.22 : layout > 0 ? 0.82 : 0.6, 0.2);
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
  return open;
}

export function apartmentPaths(rooms, facing = [], lobby = false) {
  const front = rowAccess(rooms);
  const rear = rowAccess(facing);
  const hallStart = hallCenter - hallWidth / 2 + 0.26;
  function open(x, z) {
    if (lobby && Math.abs(z - center) < 4) {
      const dz = z - center;
      if (x > 10.15 && dz < -1.04) return false;
      if (x > 10.76 && dz > 0.95) return false;
      if (x > 8.8 && dz > 3.46) return false;
    }
    if (!facing.length) return front(x, z);
    if (Math.abs(z - center) <= 1.5) return x >= -12.1 && x <= 11.5 && (x < -3.85 || x > 3.25);
    return z < center ? front(x, z) : rear(-0.6 - x, 2 * center - z);
  }
  return navigationGrid(open, { hallStart });
}

export function navigationGrid(
  open,
  { hallStart, width = 520, height = 410, x0 = -260, z0 = -60, scale = 20, startX = 0, startZ = 0 },
) {
  // A compact grid keeps six studios per floor affordable. Leave an empty
  // border so the four neighboring indices never wrap into another row.
  const size = width * height;
  const cells = new Uint8Array(size);
  const queue = new Int32Array(size);
  const prev = new Int32Array(size);
  const index = (x, z) => (Math.round(z * scale) - z0) * width + Math.round(x * scale) - x0;
  const point = (id) => new Vector3(((id % width) + x0) / scale, 0, (Math.floor(id / width) + z0) / scale);
  for (let i = 0; i < size; i++) cells[i] = +open(((i % width) + x0) / scale, (Math.floor(i / width) + z0) / scale);
  const directions = [1, -1, width, -width];
  function flood(start, end) {
    prev.fill(-1);
    prev[start] = 0;
    queue[0] = start;
    let count = 1;
    for (let i = 0; i < count; i++) {
      const id = queue[i];
      if (id === end) break;
      for (const d of directions) {
        const next = id + d;
        if (!cells[next] || prev[next] !== -1) continue;
        prev[next] = id;
        queue[count++] = next;
      }
    }
    return count;
  }
  const reachable = queue.slice(0, flood(index(startX, startZ)));
  function nearest(p) {
    let best,
      distance = Infinity;
    for (const id of reachable) {
      const dx = (id % width) + x0 - p.x * scale;
      const dz = Math.floor(id / width) + z0 - p.z * scale;
      const d = dx * dx + dz * dz;
      if (d < distance) {
        distance = d;
        best = id;
        if (d < 0.25) break;
      }
    }
    return best;
  }
  function clear(a, b) {
    // Reject blocked shortcuts cheaply before checking near-tangent corners.
    const count = Math.ceil(a.distanceTo(b) * 500);
    for (const stride of [20, 1]) {
      for (let i = stride; i < count; i += stride) {
        if (!open(a.x + ((b.x - a.x) * i) / count, a.z + ((b.z - a.z) * i) / count)) return false;
      }
    }
    return true;
  }
  function shortestPath(from, to) {
    if (clear(from, to)) return [to];
    const start = nearest(from),
      end = nearest(to);
    flood(start, end);
    // Keep only bends where a straight segment would cross an obstacle.
    const route = [to];
    for (let cell = end; cell > 0; cell = prev[cell]) route.push(point(cell));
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
        const lane = (start.z < center ? hallCenter : 2 * center - hallCenter) + direction * 0.48;
        if (Math.max(Math.abs(end.z - lane), Math.abs(start.z - lane)) > 1.8) {
          start = end;
          continue;
        }
        const a = new Vector3(start.x + direction, 0, lane);
        const b = new Vector3(end.x - direction, 0, lane);
        if (!clear(start, a) || !clear(a, b) || !clear(b, end)) {
          start = end;
          continue;
        }
        points.splice(i, 0, a, b);
        break;
      }
      start = end;
    }
    return points;
  }
  return { path: hallStart ? path : shortestPath, clear, snap: (p) => point(nearest(p)), open };
}

export function reversePaths(paths) {
  return {
    path: (from, to) => paths.path(opposite(from), opposite(to)).map(opposite),
    clear: (a, b) => paths.clear(opposite(a), opposite(b)),
    snap: (p) => opposite(paths.snap(opposite(p))),
    open: (x, z) => paths.open(-0.6 - x, 2 * center - z),
  };
}
