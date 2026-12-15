import { appointment, morningNeeds } from './routines.js';
import { places } from './places.js';
import { streetPaths, mark, stops, stairPoint } from './transit.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { AnimationClip, Vector3, VectorKeyframeTrack } from 'three';
import { residentNeeds } from './studio-needs.js';
import { buildingPlan, center, opposite, residentVisible } from './building.js';
import { apartmentPaths, reversePaths } from './studio-path.js';
import { walkingCycle, walkingCurve, steer } from './studio-walk.js';
import { hallCenter, hallWidth } from './hallway.js';

test('first actions are staggered before the phone timeout', () => {
  const residents = [101, 102, 103].map((unit) => residentNeeds(unit));
  for (const [seconds, expected] of [
    [0, [null, null, null]],
    [4, ['meal', null, null]],
    [11, ['meal', null, 'shower']],
    [7, ['meal', 'toilet', 'shower']],
  ]) {
    for (const resident of residents) resident.advance(seconds);
    assert.deepEqual(
      residents.map((r) => r.nextAction()),
      expected,
    );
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

test('seeded building has eighteen unique residents and preserves the first three units', () => {
  const plan = buildingPlan();
  assert.deepEqual(plan, buildingPlan(42));
  assert.notDeepEqual(plan, buildingPlan(43));
  assert.deepEqual(plan[0].slice(0, 3), buildingPlan(43)[0].slice(0, 3));
  assert.deepEqual(
    plan[0].slice(0, 3).map((r) => r.name),
    ['Leo', 'Max', 'Mia'],
  );
  assert.equal(new Set(plan.flat().map((r) => r.name)).size, 18);
  assert.equal(new Set(plan.flat().map((r) => r.unit)).size, 18);
  for (const floor of plan) {
    assert.equal(floor.length, 6);
    assert.equal(floor.filter((r) => r.back).length, 3);
    for (const r of floor) {
      const needs = residentNeeds(r.unit, r.levels);
      needs.advance(10);
      assert.ok(Object.values(needs.levels).every(Number.isFinite));
    }
  }
});

test('both rows can cross the lobby while avoiding the lift and stairs', () => {
  const building = apartmentPaths(rooms, rooms);
  const reverse = reversePaths(building);
  assert.ok(!building.open(0, center));
  assert.ok(building.open(6, center));
  for (const access of [building, reverse]) {
    const start = point(0, 0.25);
    const end = opposite(start);
    assert.ok(access.snap(end).distanceTo(end) <= 0.025);
    const route = access.path(start, end);
    assert.ok(route.length > 2);
    const curve = walkingCurve(start, route, access.clear);
    assert.ok(curve.getSpacedPoints(500).every((p) => access.open(p.x, p.z)));
  }
});

test('street routes use the crossing in both directions and stay out of the pond', () => {
  const outside = streetPaths();
  assert.ok(!outside.open(20, center + 5));
  assert.ok(!outside.open(35.7, center - 5.3));
  for (const paths of [outside, reversePaths(outside)]) {
    const local = (p) => (paths === outside ? p : opposite(p));
    for (const [a, b] of [
      [mark(14.7, -15), mark(40.5, 9)],
      [mark(46, -11), mark(15, 12)],
    ]) {
      const from = local(a),
        to = local(b);
      const route = paths.path(from, to);
      const samples = walkingCurve(from, route, paths.clear).getSpacedPoints(500);
      assert.ok(samples.at(-1).distanceTo(to) < 0.001);
      assert.ok(samples.every((p) => paths.open(p.x, p.z)));
      assert.ok(samples.some((p) => Math.abs(local(p).x - 20) < 0.1));
    }
  }
});

test('ground floor routes reach the elevator, stair flights and exit around reception', () => {
  const paths = apartmentPaths(rooms, rooms, true);
  assert.ok(!paths.open(10.8, center - 2.4));
  assert.ok(!paths.open(11.2, center + 2.5));
  for (const z of [-0.8, 0, 0.8]) assert.ok(paths.clear(mark(3.5, z), mark(11.45, z)));
  for (const x of [7.35, 8.45]) assert.ok(paths.clear(mark(x, -3.5), mark(x, 3.5)));
  assert.ok(paths.open(stops.lobby.x, stops.lobby.z));
  assert.ok(paths.open(11, center - 5));
  for (const stop of [stops.lift, stops.bottom, stops.landing, stops.exit]) {
    assert.ok(paths.open(stop.x, stop.z));
    assert.ok(paths.snap(stop).distanceTo(stop) < 0.04);
    const curve = walkingCurve(stops.lift, paths.path(stops.lift, stop), paths.clear);
    if (stop !== stops.lift) assert.ok(curve.getSpacedPoints(300).every((p) => paths.open(p.x, p.z)));
  }
});

test('the switchback meets on the same landing between floors', () => {
  const up = stairPoint(8, true);
  const down = stairPoint(8, false);
  assert.equal(up.y - down.y, 2.56);
  assert.equal(up.x, down.x);
  assert.ok(up.z < center && down.z > center);
});

test('both sides of the street have return routes through each business entrance', () => {
  const paths = streetPaths();
  for (const place of places) {
    const dest = mark(place.x, place.z);
    assert.ok(paths.snap(dest).distanceTo(dest) < 0.06);
    for (const [u, v] of place.furniture) {
      assert.ok(!paths.open(place.x - place.side * v, center + place.z + place.side * u));
    }
    for (const [from, to] of [
      [stops.sidewalk, dest],
      [dest, stops.sidewalk],
    ]) {
      const route = paths.path(from, to);
      const samples = walkingCurve(from, route, paths.clear).getSpacedPoints(1000);
      assert.ok(
        samples.every((p) => paths.open(p.x, p.z)),
        place.name,
      );
      assert.ok(samples.some((p) => Math.abs(p.x - place.front) < 0.1 && Math.abs(p.z - dest.z) < 0.93));
    }
  }
});

test('smoothed paths stay inside the park on shallow corner approaches', () => {
  const paths = streetPaths();
  for (const [x, z, u, v] of [
    [42, -4.9, 42, 18.4],
    [39, 18.4, 30.3, 14.8],
    [45, -4.2, 46, 7],
  ]) {
    const start = point(x, z),
      end = point(u, v);
    const route = paths.path(start, end);
    const curve = walkingCurve(start, route, paths.clear);
    assert.ok(curve.getSpacedPoints(1000).every((p) => paths.open(p.x, p.z)));
  }
});

test('businesses occupy independent lots and share marked crossings', () => {
  const paths = streetPaths();
  assert.equal(places.length, 4);
  for (const [i, a] of places.entries()) {
    for (const b of places.slice(i + 1)) {
      assert.ok(Math.abs(a.x - b.x) > (a.depth + b.depth) / 2 || Math.abs(a.z - b.z) > (a.width + b.width) / 2);
    }
  }
  for (const [west, east, crossing] of [
    ['cafe', 'restaurant', -22],
    ['office', 'grocery', 24],
  ]) {
    const target = (id) => {
      const p = places.find((p) => p.id === id);
      return mark(p.x, p.z);
    };
    const start = target(west),
      end = target(east);
    const samples = walkingCurve(start, paths.path(start, end), paths.clear).getSpacedPoints(600);
    assert.ok(samples.some((p) => Math.abs(p.x - 20) < 0.1 && Math.abs(p.z - center - crossing) < 0.83));
    assert.ok(samples.at(-1).distanceTo(end) < 0.01);
  }
});

test('public restroom paths enter through the doorway and reach both fixtures', () => {
  const paths = streetPaths();
  const businesses = places.filter((p) => p.restroom);
  assert.deepEqual(
    businesses.map((p) => p.id),
    ['cafe', 'grocery', 'office'],
  );
  for (const p of businesses) {
    const r = p.restroom;
    const at = (u, v) => mark(p.x - p.side * (r.back + v), p.z + p.side * (r.left + u));
    const door = at(r.door, r.depth);
    for (const obstacle of [at(0, 1.7), at(0.4, r.depth), at(r.sink, 0.56), at(r.toilet, 0.66)])
      assert.ok(!paths.open(obstacle.x, obstacle.z));
    const lobby = mark(p.x, p.z),
      seat = at(r.toilet, 1.25),
      wash = at(r.sink, 1.14),
      exit = at(r.door, r.depth + 0.6);
    for (const [start, end] of [
      [lobby, seat],
      [seat, wash],
      [wash, exit],
      [exit, lobby],
    ]) {
      assert.ok(paths.open(end.x, end.z), p.name);
      const samples = walkingCurve(start, paths.path(start, end), paths.clear).getSpacedPoints(500);
      assert.ok(
        samples.every((v) => paths.open(v.x, v.z)),
        p.name,
      );
      assert.ok(samples.at(-1).distanceTo(end) < 0.01, p.name);
      if (start === lobby || end === exit)
        assert.ok(
          samples.some((v) => v.distanceTo(door) < 0.39),
          p.name,
        );
    }
  }
});

test('weekday shifts end at five, repeat on Monday and leave unassigned residents free', () => {
  const minute = (day) => day * 1440 + 540;
  const plan = buildingPlan().flat();
  const workers = plan.filter((r) => appointment(r.unit, 540)?.place.id === 'office');
  assert.equal(workers.length, 5);
  for (const { unit } of workers) {
    assert.equal(appointment(unit, minute(0)).start, 540);
    assert.equal(appointment(unit, minute(4)).end, 4 * 1440 + 17 * 60);
    assert.equal(appointment(unit, 17 * 60), undefined);
    assert.equal(appointment(unit, minute(5)), undefined);
    assert.equal(appointment(unit, minute(6)), undefined);
    assert.equal(appointment(unit, minute(7)).start, minute(7));
  }
  assert.equal(appointment(102, 540), undefined);
  assert.equal(appointment(104, 540).place.id, 'cafe');
  assert.equal(appointment(104, 840), undefined);
  assert.equal(appointment(303, 840).place.id, 'cafe');
});

test('scheduled residents can reach distinct seats from both apartment rows', () => {
  const paths = streetPaths();
  const seats = new Set();
  for (const { unit, back } of buildingPlan().flat()) {
    const plan = appointment(unit, 560) || appointment(unit, 840);
    if (!plan) continue;
    const { chair, approach, place } = plan;
    assert.ok(!seats.has(chair.toArray().join()));
    seats.add(chair.toArray().join());
    assert.ok(!paths.open(chair.x, chair.z));
    const grid = back ? reversePaths(paths) : paths;
    const local = (v) => (back ? opposite(v) : v);
    const start = local(mark(place.x, place.z)),
      end = local(approach);
    assert.ok(grid.snap(end).distanceTo(end) < 0.08);
    const curve = walkingCurve(start, grid.path(start, end), grid.clear);
    assert.ok(
      curve.getSpacedPoints(300).every((p) => grid.open(p.x, p.z)),
      String(unit),
    );
  }
  assert.equal(seats.size, 9);
});

test('commuters retain staggered needs and sitting still drains each meter', () => {
  const plan = buildingPlan().flat();
  const max = plan.find((r) => r.unit === 102);
  assert.equal(morningNeeds(max.unit, max.levels), undefined);
  const worker = plan.find((r) => r.unit === 302);
  const initial = morningNeeds(worker.unit, worker.levels);
  const state = residentNeeds(worker.unit, initial);
  state.advance(30, false, true);
  for (const [key, value] of Object.entries(initial)) assert.ok(state.levels[key] < value);
  assert.ok(state.levels.Energy > initial.Energy - (30 * 100) / 480);
});

test('residents stay visible crossing the lobby threshold in both directions and from both rows', () => {
  for (const back of [false, true]) {
    const resident = { back, avatar: { scene: {} } };
    for (const x of [8, 11.45, 12.53, 12.54, 12.55, 14.7]) {
      const p = mark(x, 0.4);
      resident.avatar.scene.position = back ? opposite(p) : p;
      resident.level = x < 12.54 ? 1 : 0;
      assert.ok(residentVisible(1, resident));
      assert.ok(residentVisible(0, resident));
      assert.equal(residentVisible(2, resident), resident.level === 0);
    }
    resident.level = 2;
    assert.ok(!residentVisible(1, resident));
    assert.ok(!residentVisible(0, resident));
  }
});
