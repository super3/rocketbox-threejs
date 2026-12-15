import { takeTurn } from './traffic.js';
import { appointment } from './routines.js';
import { opposite } from './building.js';
import { stops, stairPoint, mark, streetHeight } from './transit.js';
import { studioNeeds } from './studio-needs.js';

import { walkingCycle, walkingCurve, steer, turningArc } from './studio-walk.js';
import {
  tablePose,
  phonePose,
  mealPose,
  showering,
  bedTransfer,
  footPlants,
  handWashing,
  restingLimbs,
} from './studio-poses.js';
import { AvatarAnimator } from 'rocketbox-threejs';
import { Vector2, Vector3, Raycaster, MathUtils, RingGeometry, Mesh, MeshBasicMaterial } from 'three';

const ease = (t) => MathUtils.smoothstep(t, 0, 1);
const point = (x, z) => new Vector3(x, 0, z);
const quarterTurn = Math.PI / 2;

export function studioActions(avatar, clips, furniture, camera, canvas, building, resident) {
  const { stove, bed, sofa, toilet, sink, shower, fridge, kitchen, table } = furniture;
  let paths = building.paths;
  const rinse = showering(avatar, shower);
  const washing = handWashing(avatar, sink);
  const transfer = bedTransfer(avatar, bed);
  let bedProgress;
  const resting = restingLimbs(avatar, bed);
  let restWeight = 0;
  const body = avatar.scene;
  const animator = new AvatarAnimator(avatar);
  const pelvis = avatar.getBone('Bip01 Pelvis');
  const eyeBlinks = [...avatar.morphs.keys()].filter((name) => /EyeBlink/i.test(name));
  const idle = clips.clipFor('idle_breathe', avatar);
  const { walk, stride } = walkingCycle(clips.clipFor('walk', avatar));
  const sit = clips.clipFor('sit_down_chair', avatar);
  const seated = clips.clipFor('sit_chair_idle', avatar);
  const home = point(furniture.offset, 0.25);
  // The chair clip carries the pelvis 46 cm back from the standing mark.
  const marks = {
    stand: home,
    sit: point(0.23, 0.71).applyQuaternion(sofa.quaternion).add(sofa.position),
    lie: point(bed.position.x + 1.05, bed.position.z),
    toilet: point(toilet.position.x - 0.59, toilet.position.z),
    cook: paths.snap(point(kitchen.position.x + stove.position.x, kitchen.position.z + 0.68)),
    meal: paths.snap(point(fridge.position.x - 0.36, fridge.position.z + 1.08)),
    shower: paths.snap(shower.position),
    wash: point(sink.position.x, sink.position.z + 0.58),
  };
  const angles = {
    stand: 0,
    sit: sofa.rotation.y,
    lie: quarterTurn,
    toilet: -quarterTurn,
    cook: Math.PI,
    meal: Math.PI,
    wash: Math.PI,
    shower: 0,
  };
  const ring = new Mesh(
    new RingGeometry(0.104, 0.145, 48),
    new MeshBasicMaterial({ color: 0x116a66, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  body.parent.add(ring);
  let revision = 0;
  const needs = studioNeeds(resident, building.started);
  const atTable = tablePose(avatar);
  let refreshment;
  let skippedDay = -1,
    seatedActivity,
    deskTime = 0;
  const phone = phonePose(avatar, furniture.phone, animator.bind(building.texting));
  let phoneTime = 0,
    phoneWeight = 0,
    idleSince = null;
  const food = mealPose(avatar, furniture);
  let mealStage,
    mealTime = 0;
  let current = 'stand';
  let requested = 'stand';
  const play = (clip, options = {}) => animator.play(clip, { fade: 0.16, restart: true, ...options });
  body.position.copy(home);
  play(idle);
  animator.update(0);
  const feet = footPlants(avatar);
  let plant;

  let automatic = false;
  let manualUntil = 0;
  function select(action, auto = false) {
    if (!auto) skippedDay = Math.floor(needs.minute / 1440);
    if (!auto && automatic) manualUntil = performance.now() + 10000;
    automatic = auto;
    revision++;
    requested = action;
    ring.visible = action === 'walk';
    if (ring.visible) {
      ring.position.copy(marks.walk);
      ring.position.y = ground(marks.walk) + 0.046;
    }
  }
  ring.visible = false;

  // A tap picks the furniture. A drag or pinch belongs to OrbitControls.
  const ray = new Raycaster();
  let down;
  canvas.addEventListener('pointerdown', (e) => {
    down = resident.active && e.isPrimary && e.button === 0 ? new Vector2(e.clientX, e.clientY) : null;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (down && down.distanceTo(new Vector2(e.clientX, e.clientY)) > 6) down = null;
  });
  canvas.addEventListener('pointercancel', () => {
    down = null;
  });
  canvas.addEventListener('pointerup', () => {
    if (!down || !resident.active) return;
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new Vector2(((down.x - rect.left) * 2) / rect.width - 1, 1 - ((down.y - rect.top) * 2) / rect.height),
      camera,
    );
    down = null;
    if (resident.locked) return;
    const place = building.place(building.view());
    const transit = ray.intersectObjects(place.transit, true)[0];
    if (transit) {
      if (place.entry.includes(transit.object)) {
        if (place.level) resident.go(0);
        else resident.go(1, 'lift', stops.lobby);
      } else building.choose(place.stairs.includes(transit.object) ? 'stairs' : 'lift');
      return;
    }
    const people = building.people().filter((r) => r.carrier.visible);
    const targets = people.map((r) => r.avatar.scene);
    const wc = place.restrooms?.find((r) => r.interior.userData.cutaway);
    if (wc) targets.push(wc.toilet, wc.sink, wc.sign);
    if (building.view() === resident.home) targets.push(sofa, bed, toilet, sink, shower, fridge, kitchen, table);
    const hit = ray
      .intersectObjects(targets, true)
      .find((h) => h.object.material.depthWrite || h.object.parent === shower);
    let obj = hit?.object;
    while (obj && obj !== stove && !targets.includes(obj)) obj = obj.parent;
    const person = people.find((r) => r.avatar.scene === obj);
    if (person && (person !== resident || person.level !== building.view())) {
      building.focus(person);
      return;
    }
    if (wc && [wc.toilet, wc.sink, wc.sign].includes(obj)) {
      visitRestroom(wc, obj === wc.sink);
      return;
    }
    const action = new Map([
      [bed, 'lie'],
      [sofa, 'sit'],
      [body, 'stand'],
      [sink, 'wash'],
      [shower, 'shower'],
      [fridge, 'meal'],
      [stove, 'cook'],
      [toilet, 'toilet'],
    ]).get(obj);
    if (action) {
      select(
        requested === action && action !== 'wash' && !(['meal', 'cook'].includes(action) && current === 'sit')
          ? 'stand'
          : action,
      );
      return;
    }
    const floorHit = ray.intersectObjects(place.floors, false)[0];
    if (!obj && !floorHit) return;
    const hitPoint = hit?.point || floorHit.point;
    if (building.view() !== resident.level) {
      resident.go(building.view(), 'lift', hitPoint);
      return;
    }
    let target = local(hitPoint);
    let facing;
    if (obj === kitchen) {
      target = point(target.x, obj.position.z + 0.84);
      facing = Math.PI;
    }

    marks.walk = paths.snap(target);
    angles.walk = facing;
    select('walk');
  });

  // Each step is sampled on the render clock so clips and movement stay in sync.
  function* step(seconds, sample) {
    for (let elapsed = 0; elapsed < seconds;) {
      elapsed += yield;
      sample(Math.min(1, elapsed / seconds));
    }
  }
  function ground(p) {
    if (resident.level === 0) return streetHeight(local(p).x);
    if (resident.level !== resident.home) return 0;
    return Math.abs(p.x - shower.position.x) < 0.41 && Math.abs(p.z - shower.position.z) < 0.5 ? 0.077 : 0;
  }

  let striding = false;
  let strideSpeed = 0;
  function* travel(to, facing, ticket) {
    const from = body.position.clone().setY(0);
    let route = paths.path(from, to);
    const first = route[0].clone().sub(from);
    const heading = body.rotation.y;
    const delta = Math.atan2(first.x, first.z) - heading;
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
    let motion;
    let phase;
    function startWalk(fade) {
      motion = play(walk, { restart: false, fade });
      phase = motion.time;
    }
    function advanceWalk(meters) {
      phase = (phase + (meters * walk.duration) / stride) % walk.duration;
      motion.time = phase;
      striding = motion.getEffectiveWeight() > 0.9;
    }
    if (first.length() > 0.04 && Math.abs(turn) > 0.73) {
      const arc = first.length() > 0.55 && turningArc(from, heading, turn, paths);
      if (arc) {
        startWalk(0.15);
        const duration = Math.max(arc.length / 1.1, Math.abs(arc.angle) / 3.6);
        const initial = Math.min(1, (strideSpeed * duration) / arc.length);
        let previous = 0;
        for (let elapsed = 0; elapsed < duration;) {
          const dt = yield;
          if (ticket !== revision) return;
          elapsed += dt;
          const t = Math.min(1, elapsed / duration);
          const progress = t - (1 - initial) * t * (1 - t) ** 2;
          const p = arc.point(progress);
          p.y = MathUtils.damp(body.position.y, ground(p), 18, dt);
          body.position.copy(p);
          body.rotation.y = heading + arc.angle * progress;
          strideSpeed = (arc.length * (progress - previous)) / Math.max(dt, 0.001);
          advanceWalk(arc.length * (progress - previous));
          previous = progress;
        }
      } else {
        // In a tight aisle step toward the path with alternating feet.
        // Finish a small remaining angle in stride rather than planting twice.
        const steps = Math.abs(turn) > 2.12 ? 2 : 1;
        const advance = Math.min(0.24, first.length() * 0.55);
        const start = body.position.clone();
        play(idle, { fade: 0.26, restart: false });
        strideSpeed = 0;
        for (let i = 0; i < steps; i++) {
          const end = from.clone().addScaledVector(first, (advance * (i + 1)) / (steps * first.length()));
          end.y = ground(end);
          const land = feet.plan(end, heading + (turn * (i + 1)) / steps, turn);
          yield* step(0.48, (t) => {
            body.position.lerpVectors(start, end, ease(t));
            body.rotation.y = heading + (turn * (i + ease(t))) / steps;
            plant = () => land(t);
          });
          if (ticket !== revision) return;
          start.copy(end);
        }
      }
      from.copy(body.position).setY(0);
      route = paths.path(from, to);
    }
    const curve = walkingCurve(from, route, paths.clear);
    const length = curve.getLength();
    let distance = 0,
      speed = strideSpeed;
    while (distance < length - 0.32 || (length > 0.001 && speed < 0.1)) {
      const dt = yield;
      if (ticket !== revision) return;
      const look = curve.getPoint(Math.min(1, (distance + 0.22) / length)).sub(body.position);
      const angle = Math.atan2(look.x, look.z);
      steer(body, angle, dt);
      const alignment = Math.max(0, Math.cos(angle - body.rotation.y));
      const goal = 1.28 * alignment;
      speed = MathUtils.damp(speed, goal, 9, dt);
      strideSpeed = speed;
      if (!motion && speed > 0.03 && length - distance - speed * dt > 0.32) startWalk(0.2);
      const advance = Math.min(length - distance, speed * dt);
      if (motion) advanceWalk(advance);
      distance += advance;
      const y = body.position.y;
      body.position.copy(curve.getPoint(distance / length));
      body.position.y = MathUtils.damp(y, ground(body.position), 18, dt);
    }
    strideSpeed = 0;
    const destination = to.clone().setY(ground(to));
    if (distance < length) {
      const remaining = length - distance;
      const startY = body.position.y;
      const land = feet.plan(destination, body.rotation.y);
      if (motion) motion.timeScale = 0.45;
      play(idle, { fade: 0.38 });
      yield* step(0.52, (t) => {
        const progress = MathUtils.lerp(ease(t), 1 - (1 - t) ** 2, Math.min(1, (speed * 0.26) / remaining));
        body.position.copy(curve.getPoint((distance + remaining * progress) / length));
        body.position.y = MathUtils.lerp(startY, destination.y, ease(t));
        plant = () => land(t);
      });
    } else play(idle, { fade: 0.18 });
    body.position.copy(destination);
    if (ticket !== revision) return;
    if (facing !== undefined) {
      const start = body.rotation.y;
      const angle = Math.atan2(Math.sin(facing - start), Math.cos(facing - start));
      const count = Math.ceil(Math.abs(angle) / quarterTurn);
      for (let i = 0; i < count && Math.abs(angle) > 0.01; i++) {
        const end = start + (angle * (i + 1)) / count;
        const pivot = feet.plan(destination, end, angle);
        yield* step(0.28 + Math.abs(angle / count) / 6, (t) => {
          body.rotation.y = start + (angle * (i + ease(t))) / count;
          plant = () => pivot(t);
        });
        if (ticket !== revision) return;
      }
      body.rotation.y = facing;
    }
  }

  // Reverse the same sit clip to plant both feet on the same mark when rising.
  function* lower(action, reverse, mark = marks[action]) {
    const base = ground(mark);
    const onBed = action === 'lie';
    const lift = onBed ? 0.127 : 0.023;
    const motion = play(sit, { fade: reverse ? 0 : 0.12, loop: false });
    motion.paused = true;
    body.position.copy(mark);
    // The first reverse frame must already match the seated end of the clip.
    if (reverse) {
      motion.time = sit.duration;
      body.position.y = base + lift;
    }
    yield* step(sit.duration / 1.55, (t) => {
      const phase = reverse ? 1 - t : t;
      motion.time = sit.duration * phase;
      body.position.y = base + lift * (onBed ? MathUtils.smoothstep(phase, 0.18, 0.56) : ease(phase / 0.47));
      if (onBed) bedProgress = Math.min(0, phase - 0.18);
    });
    if (reverse) {
      play(idle, { fade: 0.14 });
      return;
    }
    if (onBed) body.position.x -= 0.46;
    else if (action !== 'sit') body.position.add(point(0, -0.46).applyQuaternion(body.quaternion));
    else body.position.add(point(0, -0.46).applyQuaternion(sofa.quaternion));
    play(seated, { fade: 0 });
  }

  // Lean toward the pillow in bed space before rolling from the side onto the back.
  const anchor = new Vector3();
  function recline(t) {
    bedProgress = t;
    const roll = MathUtils.smoothstep(t, 0.32, 0.88);
    const lean = MathUtils.smoothstep(t, 0.12, 0.91);
    restWeight = MathUtils.smoothstep(t, 0.78, 0.98);
    body.rotation.set(-quarterTurn * lean, quarterTurn * (1 - roll), 0, 'XYZ');
    body.position.set(0, 0, 0);
    pelvis.getWorldPosition(anchor);
    body.position.set(
      bed.position.x + 0.59 - 0.32 * MathUtils.smoothstep(t, 0.15, 0.84),
      0.718 + 0.025 * Math.sin(Math.PI * lean),
      bed.position.z + 0.06 * roll,
    );
    body.position.sub(anchor);
    for (const name of eyeBlinks) avatar.setMorph(name, ease((t - 0.75) * 4));
  }
  function* lieDown(reverse) {
    const sitPose = play(seated, { fade: 0 });
    sitPose.paused = true;
    const breath = animator.mixer.clipAction(animator.bind(idle)).reset().setEffectiveWeight(0).play();
    // Manually blend the two poses to lift the knees before extending the legs.
    yield* step(2.55, (t) => {
      const progress = reverse ? 1 - t : t;
      const weight = MathUtils.smoothstep(progress, 0.24, 0.91);
      sitPose.setEffectiveWeight(1 - weight);
      breath.setEffectiveWeight(weight);
      animator.mixer.update(0);
      recline(progress);
    });
    const breathTime = breath.time;
    breath.stop();
    sitPose.setEffectiveWeight(1);
    if (reverse) {
      body.rotation.set(0, quarterTurn, 0, 'YXZ');
    } else {
      play(idle, { fade: 0 }).time = breathTime;
      animator.mixer.update(0);
      recline(1);
    }
  }

  function* meal(ticket, grill) {
    const { door, sandwich } = furniture;
    sandwich.scale.setScalar(1);
    try {
      mealStage = 'open';
      mealTime = 0;
      yield* step(4, (t) => {
        mealTime = t;
        door.rotation.y = 1.62 * ease((t - 0.12) / 0.26) * (1 - ease((t - 0.64) / 0.26));
      });
      mealStage = 'ingredients';
      if (ticket !== revision) return;
      const counter = paths.snap(point(kitchen.position.x - 0.21, kitchen.position.z + 0.69));
      yield* travel(counter, Math.PI, ticket);
      if (ticket !== revision) return;
      function* prepare(stage, duration) {
        mealStage = stage;
        mealTime = 0;
        for (let elapsed = 0; elapsed < duration && ticket === revision;) {
          elapsed += yield;
          mealTime = Math.min(1, elapsed / duration);
        }
      }
      yield* prepare('prep', 5);
      if (ticket !== revision) return;
      if (grill) {
        mealStage = 'carry';
        yield* travel(marks.cook, angles.cook, ticket);
        if (ticket !== revision) return;
        yield* prepare('cook', 9);
        if (ticket !== revision) return;
      }
      mealStage = 'carry';
      yield* travel(marks.sit, angles.sit, ticket);
      if (ticket !== revision) return;
      yield* lower('sit', false);
      current = 'sit';
      mealStage = 'eat';
      mealTime = 0;
      for (let elapsed = 0; elapsed < 7 && ticket === revision;) {
        elapsed += yield;
        mealTime = Math.min(1, elapsed / 7);
      }
      if (ticket === revision) needs.refill('Hunger');
    } finally {
      door.rotation.y = 0;
      mealStage = null;
      sandwich.visible = false;
    }
  }

  // The two rows have opposite headings. Transit marks are in building space.
  const local = (p) => (resident.back ? opposite(p) : p.clone());
  const yaw = (angle) => angle + (resident.back ? Math.PI : 0);
  let trip;
  resident.go = (level, mode = 'lift', target) => {
    if (resident.locked) return;
    trip = { level, mode, target };
    manualUntil = performance.now() + 12000;
    select('trip');
    building.follow(resident);
  };
  function switchLevel(level, destination) {
    resident.level = level;
    paths = building.place(level).routes[+resident.back];
    body.position.copy(local(destination));
    building.arrived(resident);
  }
  function* straight(to, seconds) {
    const from = body.position.clone();
    const end = local(to);
    const heading = Math.atan2(end.x - from.x, end.z - from.z);
    const delta = Math.atan2(Math.sin(heading - body.rotation.y), Math.cos(heading - body.rotation.y));
    if (Math.abs(delta) > 0.1) {
      const start = body.rotation.y;
      const count = Math.ceil(Math.abs(delta) / quarterTurn);
      for (let n = 0; n < count; n++) {
        const endAngle = start + (delta * (n + 1)) / count;
        const pivot = feet.plan(from, endAngle, delta);
        yield* step(0.43, (t) => {
          body.rotation.y = start + (delta * (n + ease(t))) / count;
          plant = () => pivot(t);
        });
      }
    }
    body.rotation.y = heading;
    const motion = play(walk, { fade: 0.16 });
    motion.timeScale = (from.distanceTo(end) * walk.duration) / (seconds * stride);
    yield* step(seconds, (t) => {
      body.position.lerpVectors(from, end, t);
      striding = t > 0.12;
    });
    play(idle, { fade: 0.15 });
  }
  function* elevator(level, ticket) {
    // Leave the lobby threshold clear while another resident rides.
    const lift = building.lift;
    let slot;
    try {
      if (resident.level === 1 && lift.line?.length) {
        slot = 0;
        while (lift.waiting.has(slot)) slot++;
        lift.waiting.add(slot);
        yield* travel(local(mark(-1.5 + slot * 0.9, 3.35)), yaw(Math.PI), ticket);
      }
      yield* takeTurn(
        lift,
        () => ticket === revision,
        () => ride(level, ticket),
      );
    } finally {
      if (slot !== undefined) lift.waiting.delete(slot);
    }
  }
  function* ride(level, ticket) {
    const start = building.place(resident.level);
    const end = building.place(level);
    yield* travel(local(stops.lift), yaw(Math.PI), ticket);
    if (ticket !== revision) return;
    resident.locked = true;
    try {
      yield* step(0.6, (t) => start.openLift(ease(t)));
      yield* straight(stops.cabin, 1.6);
      yield* step(0.6, (t) => start.openLift(1 - ease(t)));
      const origin = resident.level;
      // Move the cab through the shaft, switching cutaway floors midway.
      const direction = Math.sign(level - origin);
      for (let n = origin; n !== level; n += direction) {
        const departure = building.place(n),
          arrival = building.place(n + direction);
        yield* step(0.95, (t) => {
          const y = direction * 1.28 * (1 - Math.cos((t * Math.PI) / 2));
          departure.raise(y);
          body.position.y = y;
        });
        departure.raise(0);
        switchLevel(n + direction, stops.cabin.clone().setY(-direction * 1.28));
        yield* step(0.95, (t) => {
          const y = -direction * 1.28 * (1 - Math.sin((t * Math.PI) / 2));
          arrival.raise(y);
          body.position.y = y;
        });
      }
      yield* step(0.6, (t) => end.openLift(ease(t)));
      yield* straight(stops.lift, 1.6);
      yield* step(0.6, (t) => end.openLift(1 - ease(t)));
    } finally {
      resident.locked = false;
    }
  }
  function* stairs(level, ticket) {
    const up = level > resident.level;
    yield* travel(local(up ? stops.bottom : stops.landing), yaw(-quarterTurn), ticket);
    if (ticket !== revision) return;
    resident.locked = true;
    yield* straight(stairPoint(0, up), 0.35);
    for (const entering of [true, false]) {
      const side = entering ? up : !up;
      const heading = yaw(entering ? -quarterTurn : quarterTurn);
      const at = (i) => local(stairPoint(entering ? i : 8 - i, side));
      body.rotation.y = heading;
      const motion = play(walk, { fade: 0.18 });
      motion.timeScale = walk.duration / 0.84;
      yield* step(8 * 0.42, (t) => {
        const k = Math.min(7, Math.floor(8 * t)),
          u = 8 * t - k;
        body.position.lerpVectors(at(k), at(k + 1), u);
        body.position.y -= 0.055 * Math.sin(Math.PI * u);
        plant = () => feet.climb(at, k, u);
      });
      play(idle, { fade: 0.15 });
      if (entering) {
        const half = stairPoint(8, up).y;
        yield* straight(mark(-0.27, up ? -0.57 : 0.57).setY(half), 0.75);
        yield* straight(mark(-0.27).setY(half), 0.55);
        switchLevel(level, mark(-0.27).setY(-half));
        yield* straight(mark(-0.27, up ? 0.57 : -0.57).setY(-half), 0.55);
        yield* straight(stairPoint(8, !up), 0.75);
      }
    }
    yield* straight(up ? stops.landing : stops.bottom, 0.35);
    resident.locked = false;
  }
  function* doorway(out, ticket) {
    const lane = out ? 0.4 : -0.4;
    const inside = stops.exit.clone().setZ(stops.exit.z + lane);
    const outside = stops.sidewalk.clone().setZ(stops.sidewalk.z + lane);
    yield* travel(local(out ? inside : outside), yaw(out ? quarterTurn : -quarterTurn), ticket);
    if (ticket !== revision) return;
    resident.locked = true;
    const door = mark(12.54, lane).setY(-0.02);
    yield* straight(door, out ? 0.95 : 1.8);
    switchLevel(out ? 0 : 1, door);
    yield* straight(out ? outside.setY(-0.066) : inside, out ? 1.8 : 0.95);
    resident.locked = false;
  }
  function* journey({ level, mode, target }, ticket) {
    if (resident.level === 0 && level !== 0) yield* doorway(false, ticket);
    if (ticket !== revision) return;
    const floor = level || 1;
    if (resident.level && resident.level !== floor) {
      if (mode === 'stairs') {
        while (resident.level !== floor && ticket === revision)
          yield* stairs(resident.level + Math.sign(floor - resident.level), ticket);
      } else yield* elevator(floor, ticket);
    }
    if (ticket !== revision) return;
    if (!level && resident.level) yield* doorway(true, ticket);
    if (ticket !== revision) return;
    if (target) yield* travel(paths.snap(local(target)), undefined, ticket);
  }

  function visitRestroom(wc, washOnly = false, auto = false) {
    trip = { level: 0, mode: 'lift', wc, washOnly };
    select('trip', auto);
    if (!auto) building.follow(resident);
  }

  function* useRestroom(request, ticket) {
    const { wc } = request;
    const p = local(body.position);
    const center = mark(wc.place.x, wc.place.z);
    if (Math.abs(p.x - center.x) > wc.place.depth / 2 || Math.abs(p.z - center.z) > wc.place.width / 2)
      yield* travel(local(center), undefined, ticket);
    if (ticket === revision)
      yield* takeTurn(
        wc,
        () => ticket === revision,
        () => enterRestroom(request, ticket),
      );
  }
  function* enterRestroom({ wc, washOnly }, ticket) {
    const { place, toilet, sink } = wc;
    const approach = (fixture, offset) => local(fixture.localToWorld(point(0, offset))).setY(0);
    const facing = yaw(-place.side * quarterTurn);
    const exit = local(
      mark(
        place.x - place.side * (place.restroom.back + place.restroom.depth + 0.6),
        place.z + place.side * (place.restroom.left + place.restroom.door),
      ),
    );
    yield* travel(exit, undefined, ticket);
    if (ticket !== revision) return;
    try {
      if (!washOnly) {
        const seat = approach(toilet, 0.59);
        yield* travel(seat, facing, ticket);
        if (ticket !== revision) return;
        yield* step(0.4, (t) => wc.closeDoor(ease(t)));
        if (ticket !== revision) return;
        yield* lower('toilet', false, seat);
        let elapsed = 0;
        while (elapsed < 4 && ticket === revision) elapsed += yield;
        if (ticket === revision) needs.refill('Bladder');
        yield* lower('toilet', true, seat);
        if (ticket !== revision) return;
      }
      yield* travel(approach(sink, 0.58), facing + Math.PI, ticket);
      if (ticket !== revision) return;
      if (washOnly) yield* step(0.4, (t) => wc.closeDoor(ease(t)));
      yield* effectFor(washing, 5, 0.6, ticket, sink, local);
      if (ticket !== revision) return;
      needs.refill('Hygiene');
      yield* step(0.4, (t) => wc.closeDoor(1 - ease(t)));
      if (ticket === revision) yield* travel(exit, facing, ticket);
    } finally {
      wc.closeDoor(0);
    }
  }

  function* effectFor(effect, duration, fade, ticket, ...args) {
    let elapsed = 0;
    while (elapsed < duration && ticket === revision) {
      elapsed += yield;
      effect.pose(elapsed, ease(elapsed / fade) * ease((duration - elapsed) / fade), ...args);
    }
    effect.reset();
  }

  function* attend(plan, ticket) {
    const { place, side, end } = plan;
    const approach = local(plan.approach);
    const aisle = yaw(side > 0 ? 0 : Math.PI);
    const turn = place.side * side * quarterTurn;
    const chair = local(plan.chair).setY(ground(approach) + 0.023);
    const pivot = (t) => {
      body.rotation.y = aisle + turn * ease(t);
      body.position.copy(chair).add(point(0, 0.18 * (1 - ease(t))).applyQuaternion(body.quaternion));
    };
    const table = building.place(0).refreshments.get(place)[plan.index];
    const office = place.id === 'office';
    const wc = building.place(0).restrooms.find((r) => r.place === place);
    while (ticket === revision && needs.minute < end) {
      yield* travel(approach, aisle, ticket);
      if (ticket !== revision || needs.minute >= end) break;
      yield* lower('chair', false, approach);
      yield* step(0.7, pivot);
      if (office) table.display.visible = true;
      deskTime = 0;
      let nextSip = 4;
      while (ticket === revision && needs.minute < end) {
        const need = needs.nextAction();
        const snack = need === 'meal' && table.apple.visible;
        const waiting = (need === 'toilet' || need === 'shower') && wc.line?.length;
        if (need && !snack && !waiting) break;
        if (snack || (!office && deskTime >= nextSip)) {
          seatedActivity = snack ? 'Snack break' : 'At café';
          const item = snack ? table.apple : table.cup;
          refreshment = { item, origin: item.position.clone(), t: 0 };
          yield* step(4, (t) => (refreshment.t = t));
          item.position.copy(refreshment.origin);
          refreshment = null;
          if (snack) {
            item.visible = false;
            needs.refill('Hunger');
          }
          nextSip = deskTime + 24;
          continue;
        }
        seatedActivity = office ? (needs.minute >= plan.start ? 'Working' : 'At desk') : 'At café';
        deskTime += yield;
      }
      if (office) table.display.visible = false;
      // Stagger departures so the whole shift doesn't hit the exit together.
      if (office && needs.minute >= end && ticket === revision) {
        seatedActivity = 'Finishing up';
        for (let delay = plan.departureDelay; delay > 0 && ticket === revision;) delay -= yield;
      }
      seatedActivity = null;
      yield* step(0.7, (t) => pivot(1 - t));
      yield* lower('chair', true, approach);
      if (ticket !== revision || needs.minute >= end) break;
      const action = needs.nextAction();
      if (action === 'toilet' || action === 'shower') {
        yield* useRestroom({ wc, washOnly: action === 'shower' }, ticket);
      } else break;
    }
    table.apple.visible = true;
    if (ticket !== revision) return;
    const action = needs.nextAction();
    if (action) select(action, true);
    else yield* journey({ level: resident.home, mode: 'lift', target: local(home) }, ticket);
  }

  function* change() {
    while (phoneWeight > 0) phoneWeight = Math.max(0, phoneWeight - (yield) / 1.2);
    phoneTime = 0;
    if (current === 'lie') yield* lieDown(true);
    if (['lie', 'sit', 'toilet'].includes(current)) yield* lower(current, true);
    current = 'stand';
    let ticket;
    do {
      ticket = revision;
      const destination = requested === 'cook' ? 'meal' : requested;
      if (destination === 'trip') {
        yield* journey(trip, ticket);
        if (ticket === revision && trip.plan) yield* attend(trip.plan, ticket);
        if (ticket === revision && trip.wc) yield* useRestroom(trip, ticket);
      } else {
        if (destination !== 'walk' && resident.level !== resident.home)
          yield* journey({ level: resident.home }, ticket);
        if (ticket === revision) yield* travel(marks[destination], angles[destination], ticket);
      }
    } while (ticket !== revision);
    const next = requested;
    ring.visible = false;
    if (next === 'meal' || next === 'cook') yield* meal(ticket, next === 'cook');
    else if (['lie', 'sit', 'toilet'].includes(next)) {
      yield* lower(next, false);
      if (next === 'lie') yield* lieDown(false);
      if (next === 'toilet' && automatic) {
        let elapsed = 0;
        while (elapsed < 4 && ticket === revision) elapsed += yield;
      }
    } else if (next === 'shower' || next === 'wash') {
      const [effect, duration, fade] = next === 'shower' ? [rinse, 10, 0.8] : [washing, 5, 0.6];
      yield* effectFor(effect, duration, fade, ticket);
    }
    if (ticket === revision) {
      if (next === 'wash' || next === 'shower') needs.refill('Hygiene');
      if (next === 'toilet') needs.refill('Bladder');
    }
    if (next === 'trip') {
      current = 'walk';
      manualUntil = performance.now() + 12000;
    } else if (next !== 'meal' && next !== 'cook') current = next;
    completed = ticket;
    if (ticket === revision && next === 'trip') automatic = false;
    if (ticket === revision && next !== 'lie' && next !== 'sit' && (automatic || next === 'shower')) {
      const followUp = needs.nextAction();
      if (next === 'stand' || (next === 'meal' && !followUp)) automatic = false;
      else select(followUp || 'stand', true);
    }
  }

  let transition,
    completed = revision;
  return (dt) => {
    atTable.reset();
    phone.reset();
    food.reset();
    resting.reset();
    transfer.reset();
    bedProgress = undefined;
    feet.reset();
    striding = false;
    plant = null;
    washing.reset();
    rinse.reset();
    if (!transition && completed !== revision) {
      transition = change();
      transition.next();
    }
    animator.update(dt);
    if (transition) {
      if (transition.next(dt).done) transition = null;
      if (!washing.active && !rinse.active) animator.mixer.update(0);
    }
    if (refreshment) atTable.lift(refreshment, local);
    else if (seatedActivity === 'Working') atTable.type(deskTime);
    resident.activity = seatedActivity;
    food.pose(mealStage, mealTime);
    feet.support(striding && !plant);
    if (plant) plant();
    if (bedProgress !== undefined) transfer.pose(bedProgress);
    if (restWeight > 0) resting.pose(restWeight, MathUtils.smoothstep(bedProgress ?? 1, 0.78, 0.9));
    const pose = seatedActivity || (transition || revision !== completed ? 'moving' : current);
    if (pose === 'sit') {
      phoneTime += dt;
      phoneWeight = Math.min(1, phoneWeight + dt / 1.2);
    }
    if (phoneWeight > 0) phone.pose(phoneTime + 4 * (resident.unit - 101), phoneWeight);
    const standing = ['stand', 'walk', 'wash'].includes(pose);
    if (!standing || idleSince === null) idleSince = performance.now();
    resident.pose = pose;
    if (resident.active) canvas.dataset.pose = pose;
    needs.update(pose === 'lie', !!seatedActivity);
    if (!transition && completed === revision && performance.now() >= manualUntil) {
      const sleeping = current === 'lie';
      const action = needs.nextAction(sleeping);
      if (sleeping && automatic && !needs.rested()) return;
      if (sleeping && automatic && !action) select('stand', true);
      if (action) {
        const position = local(body.position);
        const wc =
          action === 'toilet' &&
          !resident.level &&
          building
            .place(0)
            .restrooms.find(
              ({ place }) =>
                Math.abs(position.x - place.x) <= place.depth / 2 &&
                Math.abs(position.z - mark(0, place.z).z) <= place.width / 2,
            );
        if (wc) visitRestroom(wc, false, true);
        else if (action === 'toilet' && current === 'toilet') needs.refill('Bladder');
        else select(action, true);
      } else {
        const plan = skippedDay === Math.floor(needs.minute / 1440) ? null : appointment(resident.unit, needs.minute);
        if (plan && !sleeping && (resident.level === 0 || needs.minute < plan.end - 65)) {
          trip = { level: 0, mode: 'lift', plan };
          select('trip', true);
        } else if (resident.level === resident.home && standing && performance.now() - idleSince >= 30000)
          select('sit', true);
      }
    }
  };
}
