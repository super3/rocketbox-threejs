import assert from 'node:assert/strict';
import test from 'node:test';
import { AnimationClip, Vector3, VectorKeyframeTrack } from 'three';
import { residentNeeds } from './studio-needs.js';
import { apartmentPaths } from './studio-path.js';
import { walkingCycle, walkingCurve, steer } from './studio-walk.js';
import { hallCenter, hallWidth } from './hallway.js';

test('first actions are staggered before the phone timeout', () => {
  const residents = [101, 102, 103].map(residentNeeds);
  for (const [seconds, expected] of [
    [0, [null, null, null]],
    [4, ['meal', null, null]],
    [11, ['meal', null, 'shower']],
    [7, ['meal', 'toilet', 'shower']],
  ]) {
    for (const resident of residents) resident.advance(seconds);
    assert.deepEqual(residents.map((r) => r.nextAction()), expected);
  }
});

test('a refill affects only that resident and new games start fresh', () => {
  const leo = residentNeeds(101);
  leo.advance(3);
  assert.equal(leo.nextAction(), 'meal');
  leo.refill('Hunger');
  assert.equal(leo.nextAction(), null);
  assert.equal(leo.levels.Hunger, 100);
  assert.equal(residentNeeds(101).levels.Hunger, 21);
});

test('sleep restores energy while other needs continue to drain', () => {
  const mia = residentNeeds(103);
  mia.advance(130);
  mia.refill('Hygiene');
  assert.equal(mia.nextAction(), 'lie');
  assert.equal(mia.nextAction(true), null);
  const before = mia.levels.Hunger;
  mia.advance(30, true);
  assert.ok(mia.rested());
  assert.equal(mia.levels.Energy, 100);
  assert.ok(mia.levels.Hunger < before);
  mia.advance(600);
  assert.deepEqual(Object.values(mia.levels), [0, 0, 0, 0]);
  assert.equal(mia.nextAction(), 'toilet');
});

test('stride extraction retains hip sway and does not edit the shared clip', () => {
  const track = new VectorKeyframeTrack('Bip01_Pelvis.position', [0, 0.5, 2], [0, 1, 1, 0.1, 1.1, 1.5, 0, 1, 2.5]);
  const source = new AnimationClip('walk', 2, [track]);
  const { walk, stride } = walkingCycle(source);
  assert.equal(stride, 1.5);
  assert.equal(track.values.at(-1), 2.5);
  const values = walk.tracks[0].values;
  assert.equal(values.at(-1), values[2]);
  assert.equal(values[5], 1.125);
  assert.equal(values[3], track.values[3]);
  assert.equal(values[4], track.values[4]);
});

test('steering takes the short turn across the angle boundary', () => {
  const body = { rotation: { y: Math.PI - 0.1 } };
  steer(body, -Math.PI + 0.1, 1 / 60);
  assert.ok(body.rotation.y > Math.PI - 0.1 && body.rotation.y < Math.PI + 0.1);
});

// Keep the floor plan and entryways, with furniture outside the test area.
const point = (x, z) => new Vector3(x, 0, z);
const rooms = [-8.2, 0, 8.2].map((offset) => {
  const room = { offset };
  for (const key of ['bed', 'sofa', 'table', 'kitchen', 'fridge', 'toilet', 'sink', 'shower'])
    room[key] = { position: point(40, 40) };
  return room;
});
const paths = apartmentPaths(rooms);

test('the widened hall is walkable up to its edge clearance, with entry only at thresholds', () => {
  assert.ok(paths.open(0, hallCenter + hallWidth / 2 - 0.31));
  assert.ok(!paths.open(0, hallCenter + hallWidth / 2));
  for (const { offset } of rooms) {
    assert.ok(paths.open(offset + 0.25, 2.76));
    assert.ok(!paths.open(offset - 1, 2.76));
  }
});

test('opposing routes pass in distinct lanes and stay on walkable floor through turns', () => {
  const a = point(-7.95, 0.25);
  const b = point(0.25, 0.25);
  function crossing(from, to) {
    const curve = walkingCurve(from, paths.path(from, to), paths.clear);
    const samples = curve.getSpacedPoints(500);
    assert.ok(samples.at(-1).distanceTo(to) < 1e-6);
    assert.ok(samples.every(({ x, z }) => paths.open(x, z)));
    return samples.find(({ x }) => Math.abs(x + 4) < 0.05).z;
  }
  assert.ok(crossing(a, b) - crossing(b, a) > 0.8);
});

test('short moves along the hall do not detour or move the target', () => {
  const target = point(1, hallCenter);
  assert.deepEqual(paths.path(point(0, hallCenter), target), [target]);
});
