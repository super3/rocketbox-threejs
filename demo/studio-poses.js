import { LineSegments, LineBasicMaterial, BufferGeometry, Float32BufferAttribute } from 'three';
import { CatmullRomCurve3, MathUtils, Vector3, Quaternion, CylinderGeometry, Mesh, MeshBasicMaterial } from 'three';

const world = (bone) => bone.getWorldPosition(new Vector3());
const rotate = (bone, q, weight) => {
  const parent = bone.parent.getWorldQuaternion(new Quaternion());
  const goal = parent.clone().invert().multiply(q).multiply(parent).multiply(bone.quaternion);
  bone.quaternion.slerp(goal, weight);
};
function aim(bone, end, target, weight) {
  const origin = world(bone);
  rotate(
    bone,
    new Quaternion().setFromUnitVectors(world(end).sub(origin).normalize(), target.clone().sub(origin).normalize()),
    weight,
  );
}

// Solve the elbow triangle in world space, keeping the wrists beneath the spout.
export function handWashing(avatar, sink) {
  const bone = (name) => avatar.getBone('Bip01 ' + name);
  const spine = bone('Spine1');
  const head = bone('Head');
  const arms = ['L', 'R'].map((side) =>
    ['UpperArm', 'Forearm', 'Hand', 'Finger2'].map((name) => bone(side + ' ' + name)),
  );
  const stream = new Mesh(
    new CylinderGeometry(0.007, 0.014, 0.207, 12),
    new MeshBasicMaterial({ color: 0x86dcff, transparent: true, opacity: 0.8 }),
  );
  stream.position.set(0, 0.957, -0.04);
  stream.visible = false;
  sink.add(stream);
  const original = new Map();
  function reset() {
    for (const [joint, rotation] of original) joint.quaternion.copy(rotation);
    original.clear();
    stream.visible = false;
  }
  function pose(t, weight, basin = sink, toLocal = (p) => p) {
    if (stream.parent !== basin) basin.add(stream);
    const targetPoint = (p) => toLocal(basin.localToWorld(p));
    const orientation = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), avatar.scene.rotation.y - Math.PI);
    stream.visible = weight > 0.75;
    if (weight <= 0) return;
    for (const joint of [spine, head, ...arms.flat()]) original.set(joint, joint.quaternion.clone());
    const bend = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.65);
    bend.premultiply(orientation).multiply(orientation.clone().invert());
    rotate(spine, bend, weight);
    rotate(head, bend, 0.65 * weight);
    arms.forEach(([upper, fore, hand, finger], i) => {
      const side = i ? 1 : -1;
      const rub = Math.sin(t * 10) * side;
      const wrist = targetPoint(new Vector3(side * 0.061, 0.974 + 0.014 * side, 0.061 + rub * 0.028));
      const shoulder = world(upper),
        elbow = world(fore);
      const a = shoulder.distanceTo(elbow),
        b = elbow.distanceTo(world(hand));
      const axis = wrist.clone().sub(shoulder);
      const distance = Math.min(a + b - 0.001, axis.length());
      axis.normalize();
      const along = (a * a - b * b + distance * distance) / (2 * distance);
      const out = new Vector3(side, -0.8, 0.4).applyQuaternion(orientation);
      out.addScaledVector(axis, -out.dot(axis)).normalize();
      const target = shoulder
        .addScaledVector(axis, along)
        .addScaledVector(out, Math.sqrt(Math.max(0, a * a - along * along)));
      aim(upper, fore, target, weight);
      aim(fore, hand, wrist, weight);
      aim(hand, finger, targetPoint(new Vector3(-side * 0.012, 0.95 + side * 0.012, -0.048 + rub * 0.028)), weight);
    });
  }
  return {
    reset,
    pose,
    get active() {
      return original.size > 0;
    },
  };
}

// Adjust the standing breath clip in the bed's frame. Keep the ankle and
// wrist centers one shoe heel / palm thickness above the bedding.
export function restingLimbs(avatar, bed) {
  const sides = ['L', 'R'].map((side) =>
    ['Thigh', 'Calf', 'Foot', 'UpperArm', 'Forearm', 'Hand', 'Finger2'].map((n) =>
      avatar.getBone('Bip01 ' + side + ' ' + n),
    ),
  );
  const normal = new Vector3(1, 0, 0);
  const originals = new Map();
  function lower(joint, end, height, weight) {
    const start = world(joint),
      offset = world(end).sub(start);
    const angle =
      Math.atan2(offset.y, offset.z) -
      Math.asin(MathUtils.clamp((height - start.y) / Math.hypot(offset.y, offset.z), -1, 1));
    originals.set(joint, joint.quaternion.clone());
    rotate(joint, new Quaternion().setFromAxisAngle(normal, angle), weight);
  }
  const surface = bed.scale.y * 0.67;
  return {
    reset() {
      for (const [bone, q] of originals) bone.quaternion.copy(q);
      originals.clear();
    },
    pose(weight, pillow) {
      // Support the head on the pillow without rotating the legs.
      const spine = avatar.getBone('Bip01 Spine1');
      originals.set(spine, spine.quaternion.clone());
      rotate(spine, new Quaternion().setFromAxisAngle(normal, 0.16), pillow);
      for (const [thigh, calf, foot, arm, fore, hand, finger] of sides) {
        lower(thigh, calf, surface + 0.092, weight);
        lower(calf, foot, surface + 0.075, weight);
        lower(arm, fore, surface + 0.065, weight);
        lower(fore, hand, surface + 0.046, weight);
        lower(hand, finger, surface + 0.029, weight);
      }
    },
  };
}

// Capture idle ankle offsets before walking. During a stop, only the swinging
// foot travels toward its offset. The other ankle stays fixed in world space.
export function footPlants(avatar) {
  const legs = ['L', 'R'].map((side) => {
    const [hip, knee, foot] = ['Thigh', 'Calf', 'Foot'].map((n) => avatar.getBone('Bip01 ' + side + ' ' + n));
    return {
      hip,
      knee,
      foot,
      toe: avatar.getBone('Bip01 ' + side + ' Toe0'),
      offset: world(foot).sub(avatar.scene.position),
      rotation: foot.getWorldQuaternion(new Quaternion()),
    };
  });
  const saved = new Map();
  function reset() {
    for (const [bone, q] of saved) bone.quaternion.copy(q);
    saved.clear();
  }
  // Hold the ball of the foot as the heel lifts. Fade the correction
  // during toe-off and cap it so a sharp turn cannot twist the leg.
  function support(walking) {
    for (const leg of legs) {
      const { hip, knee, foot, toe } = leg;
      if (!walking && !leg.anchor) continue;
      const contact = world(toe);
      const height = contact.y - avatar.scene.position.y;
      if (!walking || height > 0.055) {
        leg.anchor = null;
        continue;
      }
      if (!leg.anchor && height < 0.016) leg.anchor = contact.clone();
      if (!leg.anchor) continue;
      const shift = leg.anchor.clone().sub(contact).setY(0).clampLength(0, 0.065);
      const weight = 1 - MathUtils.smoothstep(height, 0.016, 0.055);
      const rotation = foot.getWorldQuaternion(new Quaternion());
      for (const bone of [hip, knee, foot]) saved.set(bone, bone.quaternion.clone());
      // Preserve the original bend plane even when the ankle shifts past the knee.
      const axis = world(foot).sub(world(hip)).normalize();
      const bend = world(knee).sub(world(hip));
      bend.addScaledVector(axis, -bend.dot(axis));
      reach(hip, knee, foot, world(foot).addScaledVector(shift, weight), bend, 1);
      foot.quaternion.copy(knee.getWorldQuaternion(new Quaternion()).invert().multiply(rotation));
    }
  }
  function plan(destination, yaw, turn = 0) {
    const facing = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw);
    const steps = legs.map((leg) => ({
      ...leg,
      from: world(leg.foot),
      start: leg.foot.getWorldQuaternion(new Quaternion()),
      to: leg.offset.clone().applyQuaternion(facing).add(destination),
      end: facing.clone().multiply(leg.rotation),
    }));
    // Finish the airborne step first. When both shoes are down, move
    // the trailing shoe first, or lead a pivot with the outside step.
    const [left, right] = steps;
    const height = left.from.y - right.from.y;
    if (
      turn
        ? turn < 0
        : Math.abs(height) > 0.035
          ? height < 0
          : left.from.distanceTo(left.to) < right.from.distanceTo(right.to)
    )
      steps.reverse();
    return (t) => {
      steps.forEach(({ hip, knee, foot, from, start, to, end }, i) => {
        for (const bone of [hip, knee, foot]) saved.set(bone, bone.quaternion.clone());
        const u = MathUtils.smoothstep(t, i * 0.5, (i + 1) * 0.5);
        const target = from.clone().lerp(to, u);
        target.y += Math.min(0.065, from.distanceTo(to) * 0.35) * 4 * u * (1 - u);
        // Ease the knee back to its natural angle between consecutive turn steps.
        const weight = turn ? MathUtils.smoothstep(t, 0, 0.15) * (1 - MathUtils.smoothstep(t, 0.85, 1)) : 1;
        reach(hip, knee, foot, target, new Vector3(0, 0, 1).applyQuaternion(avatar.scene.quaternion), weight);
        foot.quaternion.copy(
          foot.parent.getWorldQuaternion(new Quaternion()).invert().multiply(start.clone().slerp(end, u)),
        );
      });
    };
  }
  function climb(at, k, u) {
    const facing = avatar.scene.quaternion;
    legs.forEach(({ hip, knee, foot, offset, rotation }, i) => {
      for (const bone of [hip, knee, foot]) saved.set(bone, bone.quaternion.clone());
      const moving = i === k % 2;
      const target = moving ? at(Math.max(0, k - 1)).lerp(at(k + 1), MathUtils.smoothstep(u, 0, 1)) : at(k);
      if (moving) target.y += 0.17 * Math.sin(u * Math.PI);
      target.add(offset.clone().applyQuaternion(facing));
      reach(hip, knee, foot, target, new Vector3(0, 0, 1).applyQuaternion(facing), 1);
      foot.quaternion.copy(knee.getWorldQuaternion(new Quaternion()).invert().multiply(facing).multiply(rotation));
    });
  }
  return { plan, reset, support, climb };
}

function reach(hip, knee, foot, target, forward, weight) {
  const origin = world(hip),
    joint = world(knee);
  const a = origin.distanceTo(joint),
    b = joint.distanceTo(world(foot));
  const axis = target.clone().sub(origin);
  const distance = Math.min(axis.length(), a + b - 0.0001);
  axis.normalize();
  const along = (a * a - b * b + distance * distance) / (2 * distance);

  forward.addScaledVector(axis, -forward.dot(axis)).normalize();
  const bend = origin
    .addScaledVector(axis, along)
    .addScaledVector(forward, Math.sqrt(Math.max(0, a * a - along * along)));
  aim(hip, knee, bend, weight);
  aim(knee, foot, target, weight);
}

// The shoes must clear the outside edge of the duvet before moving inward.
// Stagger the ankles so the knees can fold while the left hand takes weight.
export function bedTransfer(avatar, bed) {
  const limb = (side, names) => names.map((name) => avatar.getBone('Bip01 ' + side + ' ' + name));
  const arm = limb('L', ['UpperArm', 'Forearm', 'Hand']);
  const legs = ['L', 'R'].map((side) => limb(side, ['Thigh', 'Calf', 'Foot']));
  const paths = legs.map(
    (_, i) =>
      new CatmullRomCurve3(
        [
          [1.04, 0.11, i ? 0.15 : -0.09],
          [i ? 1.02 : 1.09, 0.24, i ? 0.32 : 0],
          [i ? 0.91 : 1.08, 0.49, i ? 0.55 : 0.22],
          [i ? 0.81 : 0.94, 0.79, i ? 0.64 : 0.46],
          [i ? 0.36 : 0.62, 0.755, i ? 0.72 : 0.67],
          [i ? 0.13 : 0.37, 0.7, 0.85],
        ].map((p) => new Vector3(...p).add(bed.position)),
      ),
  );
  const originals = new Map();
  function pose(t) {
    // Clear the rising thigh with the free arm.
    const raise = MathUtils.smoothstep(t, 0.16, 0.36) * (1 - MathUtils.smoothstep(t, 0.47, 0.68));
    if (raise > 0) {
      const upper = avatar.getBone('Bip01 R UpperArm');
      originals.set(upper, upper.quaternion.clone());
      rotate(upper, new Quaternion().setFromAxisAngle(new Vector3(-0.6, 0, 0.8), 0.39), raise);
    }
    const brace = MathUtils.smoothstep(t, 0, 0.2) * (1 - MathUtils.smoothstep(t, 0.65, 0.82));
    if (brace > 0) {
      for (const bone of arm) originals.set(bone, bone.quaternion.clone());
      const release = MathUtils.smoothstep(t, 0.45, 0.74);
      const wrist = bed.position.clone().add(new Vector3(0.56, 0.731, -0.32 + 0.39 * release));
      reach(...arm, wrist, new Vector3(-1, 0.3, -0.2), brace);
      const fingers = avatar.getBone('Bip01 L Finger2');
      aim(arm[2], fingers, world(arm[2]).add(new Vector3(1 - release, -0.13, release)), brace);
    }
    const lift = MathUtils.smoothstep(t, -0.18, 0) * (1 - MathUtils.smoothstep(t, 0.69, 0.91));
    if (lift > 0)
      legs.forEach((leg, i) => {
        for (const bone of leg) originals.set(bone, bone.quaternion.clone());
        const phase = MathUtils.clamp((t - 0.1 + i * 0.05) / 0.81, 0, 1);
        const swing = MathUtils.smoothstep(t, 0.05, 0.25);
        const foot = leg[2];
        const orientation = foot.getWorldQuaternion(new Quaternion());
        const target = paths[i].getPoint(phase);
        const planted = world(foot);
        planted.y = i ? 0.11 : 0.105;
        target.lerp(planted, 1 - swing);
        const up = MathUtils.smoothstep(t, 0.22, 0.72);
        reach(...leg, target, new Vector3(1 - up, up, 0.25 * swing), lift);
        const flat = foot.parent.getWorldQuaternion(new Quaternion()).invert().multiply(orientation);
        foot.quaternion.slerp(flat, 1 - swing);
      });
  }
  function reset() {
    for (const [bone, q] of originals) bone.quaternion.copy(q);
    originals.clear();
  }
  return { pose, reset };
}

// Droplets fall in the shower's local frame, from the rain head to the tray.
export function showering(avatar, shower) {
  const geometry = new BufferGeometry();
  const drops = new Float32BufferAttribute(new Float32Array(320 * 6), 3);
  geometry.setAttribute('position', drops);
  const spray = new LineSegments(
    geometry,
    new LineBasicMaterial({ color: 0x9cdeff, transparent: true, opacity: 0.79, depthWrite: false }),
  );
  spray.name = 'Running water';
  spray.frustumCulled = false;
  spray.visible = false;
  spray.raycast = () => {};
  shower.add(spray);
  const head = avatar.getBone('Bip01 Head');
  const arms = ['L', 'R'].map((side) =>
    ['UpperArm', 'Forearm', 'Hand', 'Finger2'].map((part) => avatar.getBone('Bip01 ' + side + ' ' + part)),
  );
  const saved = new Map();
  function reset() {
    for (const [bone, q] of saved) bone.quaternion.copy(q);
    saved.clear();
    spray.visible = false;
  }
  function pose(t, weight) {
    if (weight <= 0) return;
    spray.visible = true;
    for (let i = 0; i < drops.count / 2; i++) {
      const angle = i * 2.39996;
      const radius = Math.sqrt(((i % 41) + 1) / 41);
      const f = (i * 0.41421356 + t * 1.75) % 1;
      for (let j = 0; j < 2; j++) {
        const fall = Math.min(1, 0.4 * f + 0.6 * f * f + j * 0.036);
        const r = radius * (0.135 + fall * 0.235);
        drops.setXYZ(i * 2 + j, -0.02 + r * Math.cos(angle), 1.995 - 1.925 * fall, r * Math.sin(angle));
      }
    }
    drops.needsUpdate = true;
    for (const bone of [head, ...arms.flat()]) saved.set(bone, bone.quaternion.clone());
    rotate(head, new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.21 + 0.08 * Math.sin(t * 3)), weight);
    arms.forEach(([upper, fore, hand, finger], i) => {
      const side = i ? -1 : 1;
      const rub = Math.sin(t * 6 + i * Math.PI);
      const hair = MathUtils.smoothstep(t, 0.7, 2) * (1 - MathUtils.smoothstep(t, 5, 6.4));
      const wrist = avatar.scene.localToWorld(new Vector3(side * 0.075, 1.32 + rub * 0.055, 0.195));
      wrist.lerp(world(head).add(new Vector3(side * 0.122, 0.085 + rub * 0.032, 0.075)), hair);
      reach(upper, fore, hand, wrist, new Vector3(side, -0.4, 0.75), weight);
      aim(hand, finger, wrist.clone().add(new Vector3(-side * 0.085, 0.05 * hair, -0.05)), weight);
    });
  }
  return {
    pose,
    reset,
    get active() {
      return spray.visible;
    },
  };
}

export function mealPose(avatar, { sandwich, plate, fridge, kitchen, door, pan, spatula, steam }) {
  const bone = (name) => avatar.getBone('Bip01 ' + name);
  const arm = ['UpperArm', 'Forearm', 'Hand', 'Finger2'].map((name) => bone('R ' + name));
  const saved = new Map();
  const support = ['UpperArm', 'Forearm', 'Hand', 'Finger2'].map((n) => bone('L ' + n));
  const shelf = fridge.position.clone().add(new Vector3(-0.12, 0.875, 0.115));
  const board = kitchen.position.clone().add(new Vector3(-0.21, 0.962, 0.095));
  const loose = [
    [-0.05, 0, 0],
    [0.04, 0.024, 0.027],
    [0.042, 0.039, 0.027],
    [0.035, 0.054, 0.02],
    [-0.05, 0.027, -0.025],
  ];
  function layOut(t) {
    sandwich.children.forEach((part, i) => {
      const stack = i === 0 ? t : MathUtils.smoothstep(t, (i - 1) * 0.2, i * 0.2);
      part.position.set(...loose[i]).lerp(new Vector3(0, i * 0.019, 0), stack);
      part.rotation.y = (i % 2 ? 0.16 : 0) + (1 - stack) * (i - 2) * 0.12;
    });
  }
  const up = new Vector3(0, 1, 0);
  function reset() {
    for (const [joint, q] of saved) joint.quaternion.copy(q);
    saved.clear();
  }
  function pose(stage, t) {
    pan.visible = stage === 'cook';
    const yaw = avatar.scene.rotation.y;
    const offset = (x, y, z) => new Vector3(x, y, z).applyAxisAngle(up, yaw);
    const hold = world(bone('Pelvis')).add(offset(0.075, 0.24, 0.34));
    const pickup = stage === 'open' ? MathUtils.smoothstep(t, 0.42, 0.68) : 1;
    plate.visible = !!stage;
    sandwich.visible = !!stage;
    if (!stage) return;
    const setDown = stage === 'prep' ? MathUtils.smoothstep(t, 0, 0.16) * (1 - MathUtils.smoothstep(t, 0.82, 1)) : 0;
    plate.position.copy(shelf).lerp(hold, pickup).lerp(board, setDown);
    const [shoulder, elbow, palm, index] = support;
    for (const joint of support) saved.set(joint, joint.quaternion.clone());
    const supportWeight = stage === 'open' ? MathUtils.smoothstep(t, 0.26, 0.43) : 1;
    const under = plate.position.clone().add(offset(0.063, -0.056, -0.075));
    reach(shoulder, elbow, palm, under, offset(1, -0.9, 0.1), supportWeight);
    aim(palm, index, world(palm).add(offset(-0.045, 0.019, 0.1)), supportWeight);
    const served = plate.position.clone().add(new Vector3(0, 0.024, 0));
    sandwich.position.copy(served);
    layOut(stage === 'prep' ? MathUtils.smoothstep(t, 0.15, 0.84) : ['open', 'ingredients'].includes(stage) ? 0 : 1);
    let target = served.clone(),
      weight = 1;
    if (stage === 'ingredients' || stage === 'carry') weight = 0;
    if (stage === 'open') {
      target = door.localToWorld(new Vector3(-0.69, 1.09, 0.15));
      weight = MathUtils.smoothstep(t, 0, 0.16) * (1 - MathUtils.smoothstep(t, 0.85, 1));
    }
    if (stage === 'cook') {
      const lift = MathUtils.smoothstep(t, 0.85, 1);
      const place = MathUtils.smoothstep(t, 0, 0.15);
      const press = 0.5 + 0.5 * Math.cos(t * 10 * Math.PI);
      sandwich.position.lerp(world(pan).add(new Vector3(0, 0.037, 0)), place * (1 - lift));
      sandwich.position.y += 0.09 * Math.sin((place - lift) * Math.PI);
      spatula.visible = t > 0.16 && t < 0.85;
      spatula.position.set(0.028 * Math.sin(10 * Math.PI * t), 0.133 + 0.065 * press, 0.025);
      spatula.rotation.x = -0.59;
      const pressWeight = MathUtils.smoothstep(t, 0.15, 0.23) * (1 - MathUtils.smoothstep(t, 0.77, 0.85));
      target.copy(sandwich.position).lerp(spatula.localToWorld(new Vector3(-0.052, 0.017, 0.205)), pressWeight);
      weight = MathUtils.smoothstep(t, 0, 0.08);
      const head = bone('Head');
      saved.set(head, head.quaternion.clone());
      rotate(head, new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.42), weight * (1 - lift));
      steam.forEach((puff, i) => {
        const f = (t * 7 + i / steam.length) % 1;
        puff.position.set(
          0.094 * Math.cos(i * 2.4) + 0.03 * Math.sin(f * 5),
          0.095 + 0.32 * f,
          0.09 * Math.sin(i * 2.4),
        );
        puff.scale.setScalar(0.012 + 0.035 * f);
        puff.material.opacity = 0.31 * Math.sin(f * Math.PI) * MathUtils.smoothstep(t, 0.1, 0.4) * (1 - lift);
      });
    }
    if (stage === 'prep') {
      const phase = MathUtils.smoothstep(t, 0.15, 0.84);
      sandwich.children.forEach((part, i) => {
        if (i > 0) part.position.y += 0.065 * Math.sin(Math.PI * MathUtils.smoothstep(phase, (i - 1) * 0.2, i * 0.2));
      });
      target.copy(served).add(new Vector3(0.04, 0.105 + 0.045 * Math.abs(Math.sin(phase * 5 * Math.PI)), 0.08));
      weight = setDown;
    }
    if (stage === 'eat') {
      const bite = Math.sin(t * 3 * Math.PI) ** 4;
      target.lerp(world(bone('Head')).add(offset(0, -0.085, 0.17)), bite);
      sandwich.scale.setScalar(1 - 0.23 * Math.floor(t * 3 + 0.5));
      weight = 1 - MathUtils.smoothstep(t, 0.87, 1);
    }
    if (stage === 'eat') sandwich.position.copy(target);
    sandwich.rotation.y = yaw;
    const [upper, fore, hand, finger] = arm;
    for (const joint of arm) saved.set(joint, joint.quaternion.clone());
    const wrist = target.clone().add(offset(-0.052, -0.045, -0.05));
    reach(upper, fore, hand, wrist, offset(-1, -0.6, 0.1), weight);
    const grip = stage === 'cook' ? offset(0.065, -0.015, 0.06) : offset(0.04, 0.02, 0.1);
    aim(hand, finger, world(hand).add(grip), weight);
  }
  return { pose, reset };
}

// Layer the texting arm over the couch clip. The standing take moves the
// left arm to the hip, so leave that arm resting on the seated thigh.
export function phonePose(avatar, phone, clip) {
  const arm = clip.tracks
    .filter((track) => /^Bip01_R_(Clavicle|UpperArm|Forearm|Hand|Finger\d+)\.quaternion$/.test(track.name))
    .map((track) => ({
      joint: avatar.scene.getObjectByName(track.name.split('.')[0]),
      sample: track.createInterpolant(),
    }));
  const head = avatar.getBone('Bip01 Head');
  const hand = avatar.getBone('Bip01 R Hand');
  // Wrist orientation and device centre at 10s in the male texting take.
  const reference = new Quaternion(-0.356474, -0.571836, -0.370595, 0.63921).normalize().invert();
  const grip = new Vector3(0.04, 0.074, 0.108).applyQuaternion(reference);
  const tilt = reference.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.52));
  grip.add(new Vector3(0.0014, 0.0023, -0.0028).applyQuaternion(tilt));
  const adjustment = new Vector3(-0.113, 0.239, 0.18);
  tilt.multiply(new Quaternion().setFromAxisAngle(adjustment.clone().normalize(), adjustment.length()));
  const saved = new Map();
  function reset() {
    for (const [joint, q] of saved) joint.quaternion.copy(q);
    saved.clear();
    phone.visible = false;
  }
  function pose(time, progress) {
    const lift = MathUtils.smoothstep(progress, 0, 1);
    // Ping-pong through the sustained texting part, skipping the standing intro and outro.
    const phase = 10 - 3.9 * Math.cos(time / 3.9);
    for (const { joint, sample } of arm) {
      saved.set(joint, joint.quaternion.clone());
      joint.quaternion.slerp(new Quaternion().fromArray(sample.evaluate(phase)), lift);
    }
    saved.set(head, head.quaternion.clone());
    rotate(
      head,
      new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0).applyQuaternion(avatar.scene.quaternion), 0.49),
      lift,
    );
    const wrist = hand.getWorldQuaternion(new Quaternion());
    // Turn the entire grip about the wrist. Match the screen normal to
    // the line of sight without moving the device through the fingers.
    const eye = world(avatar.getBone('Bip01 REye'));
    const sight = eye.sub(world(hand));
    const outward = new Vector3(0, 0, -1).applyQuaternion(tilt);
    const along = grip.dot(outward);
    const depth = Math.sqrt(Math.max(0, sight.lengthSq() - grip.lengthSq() + along * along)) - along;
    const desired = grip.clone().addScaledVector(outward, depth).applyQuaternion(wrist);
    rotate(hand, new Quaternion().setFromUnitVectors(desired.normalize(), sight.normalize()), lift);
    hand.getWorldQuaternion(wrist);
    phone.position.copy(grip).applyQuaternion(wrist).add(world(hand));
    phone.quaternion.copy(wrist).multiply(tilt);
    phone.visible = progress > 0.3;
    // Ease the fingertips around the case, with the thumb on the touchscreen side.
    for (const i of [0, 2, 3, 4]) {
      const joint = avatar.getBone('Bip01 R Finger' + i);
      const tip = avatar.getBone('Bip01 R Finger' + i + '2');
      const delta = new Vector3(0, 0, i === 0 ? -0.022 : 0.012).applyQuaternion(phone.quaternion);
      aim(joint, tip, world(tip).add(delta), lift);
    }
  }
  return { pose, reset };
}

// Layer alternating keystrokes over the seated idle clip.
export function tablePose(avatar) {
  const arms = ['L', 'R'].map((side) =>
    ['UpperArm', 'Forearm', 'Hand', 'Finger2'].map((name) => avatar.getBone('Bip01 ' + side + ' ' + name)),
  );
  const saved = new Map();
  function reset() {
    for (const [joint, q] of saved) joint.quaternion.copy(q);
    saved.clear();
  }
  function lift({ item, origin, t }, local) {
    const [upper, fore, hand, finger] = arms[1];
    for (const joint of arms[1]) saved.set(joint, joint.quaternion.clone());
    const offset = (x, y, z) => new Vector3(x, y, z).applyQuaternion(avatar.scene.quaternion);
    const weight = MathUtils.smoothstep(t, 0, 0.2) * (1 - MathUtils.smoothstep(t, 0.8, 1));
    const raised = MathUtils.smoothstep(t, 0.2, 0.46) * (1 - MathUtils.smoothstep(t, 0.57, 0.8));
    const target = local(item.parent.localToWorld(origin.clone()));
    target.lerp(world(avatar.getBone('Bip01 Head')).add(offset(0, -0.115, 0.17)), raised);
    item.position.copy(item.parent.worldToLocal(local(target)));
    const wrist = target.clone().add(offset(-0.1, -0.035, -0.058));
    reach(upper, fore, hand, wrist, offset(-1, -0.5, -0.2), weight);
    aim(hand, finger, target, weight);
  }
  function type(t) {
    const body = avatar.scene;
    const weight = MathUtils.smoothstep(t, 0, 0.6);
    arms.forEach(([upper, fore, hand, finger], i) => {
      const side = i ? -1 : 1;
      for (const joint of arms[i]) saved.set(joint, joint.quaternion.clone());
      const tap = 0.016 * Math.sin(t * 16 + side * 1.6) * Math.max(0, Math.sin(t * 1.8) + 0.6);
      const wrist = new Vector3(side * 0.135 + 0.025 * Math.sin(t * 4), 0.914 + tap, 0.414)
        .applyQuaternion(body.quaternion)
        .add(body.position);
      reach(upper, fore, hand, wrist, new Vector3(side, -1, -0.5).applyQuaternion(body.quaternion), weight);
      aim(hand, finger, wrist.add(new Vector3(0, -0.049, 0.113).applyQuaternion(body.quaternion)), weight);
    });
  }
  return { reset, type, lift };
}
