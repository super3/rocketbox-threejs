import { CurvePath, LineCurve3, QuadraticBezierCurve3, MathUtils } from 'three';

// Remove only the net travel. The pelvis still sways and accelerates
// within each stride, keeping the supporting shoe over its contact point.
export function walkingCycle(source) {
  const walk = source.clone();
  const { times, values } = walk.tracks.find((track) => track.name === 'Bip01_Pelvis.position');
  const stride = values.at(-1) - values[2];
  for (let i = 0; i < times.length; i++) values[i * 3 + 2] -= stride * (times[i] / walk.duration);
  return { walk, stride };
}

export function walkingCurve(from, points, clear) {
  const curve = new CurvePath();
  let start = from;
  function line(p) {
    if (start.distanceTo(p) > 0.00001) curve.add(new LineCurve3(start, p));
    start = p;
  }
  points.forEach((corner, i) => {
    const next = points[i + 1];
    if (!next) {
      line(corner);
      return;
    }
    // Trim the two straight segments only as far as the corner allows.
    const a = start.distanceTo(corner),
      b = corner.distanceTo(next);
    for (let r = Math.min(0.46, a * 0.48, b * 0.48); r > 0.015; r *= 0.5) {
      const entry = corner.clone().lerp(start, r / a),
        exit = corner.clone().lerp(next, r / b);
      if (!clear(entry, exit)) continue;
      line(entry);
      curve.add(new QuadraticBezierCurve3(entry, corner, exit));
      start = exit;
      return;
    }
    line(corner);
  });
  return curve;
}

export function steer(body, angle, dt) {
  const delta = angle - body.rotation.y;
  const shortest = Math.atan2(Math.sin(delta), Math.cos(delta));
  body.rotation.y += MathUtils.clamp(shortest * (1 - Math.exp(-10 * dt)), -4.6 * dt, 4.6 * dt);
}

// Start a redirection tangent to the current stride. Prefer a broad arc,
// shortening the radius near walls and trying either side for a U-turn.
export function turningArc(from, heading, delta, paths) {
  const angles = [delta];
  if (Math.abs(delta) > 2.65) angles.push(delta - Math.sign(delta) * 2 * Math.PI);
  for (const radius of [0.32, 0.23, 0.15]) {
    for (const angle of angles) {
      const signed = radius * Math.sign(angle);
      const point = (t) => {
        const yaw = heading + angle * t;
        const p = from.clone();
        p.x += signed * (Math.cos(heading) - Math.cos(yaw));
        p.z += signed * (Math.sin(yaw) - Math.sin(heading));
        return p;
      };
      const length = radius * Math.abs(angle);
      const samples = Math.ceil(length / 0.015);
      let clear = true;
      for (let i = 1; i <= samples; i++) {
        const p = point(i / samples);
        if (!paths.open(p.x, p.z)) {
          clear = false;
          break;
        }
      }
      if (clear) return { angle, point, length };
    }
  }
}
