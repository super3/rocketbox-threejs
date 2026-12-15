import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Mesh } from 'three';
import { nearEntrance, slidingDoors } from './entrances.js';
import { separateWalkers, takeTurn } from './traffic.js';

test('sliding doors clear a walking resident from either side and wait for the last visitor', () => {
  const root = new Group();
  const builder = (group) => () => {
    const mesh = new Mesh();
    group.add(mesh);
    return mesh;
  };
  const doors = slidingDoors(root, builder, 5.5);
  const [left, right] = root.children;
  const width = () => right.position.x - left.position.x - 1.3;
  for (const side of [-1, 1]) {
    assert.equal(width(), 0);
    for (let i = 0; i <= 40; i++) {
      const x = 9 + side * (3 - i * 0.1);
      doors(nearEntrance([{ x, z: -20.8 }], 9, -20), 0.075);
      if (Math.abs(x - 9) < 0.6) assert.ok(width() > 2.4);
    }
    doors(
      nearEntrance(
        [
          { x: 13, z: -20 },
          { x: 9, z: -19.2 },
        ],
        9,
        -20,
      ),
      1,
    );
    assert.ok(width() > 2.4);
    doors(false, 0.25);
    assert.ok(width() > 0 && width() < 2.4);
    doors(false, 1);
  }
});

test('residents take turns before walking to a shared doorway and cancellation releases the queue', () => {
  const resource = {},
    arrivals = [];
  const wait = (id) =>
    takeTurn(
      resource,
      () => true,
      function* () {
        arrivals.push(id);
        yield;
      },
    );
  const a = wait(1),
    b = wait(2),
    c = wait(3);
  a.next();
  b.next();
  c.next();
  assert.deepEqual(arrivals, [1]);
  b.return();
  a.next();
  c.next();
  assert.deepEqual(arrivals, [1, 3]);
  c.next();
  assert.equal(resource.line.length, 0);
});

test('walkers pass without touching, stay inside the corridor and recover their route', () => {
  const walker = () => ({ level: 0, mobile: true, x: 0, z: 0, open: (x, z) => Math.abs(z) <= 0.5 });
  const a = walker(),
    b = walker();
  for (let step = -50; step <= 50; step++) {
    a.x = step / 20;
    b.x = -a.x;
    separateWalkers([a, b], 0.04);
    assert.ok(Math.hypot(a.x + a.dx - b.x - b.dx, a.dz - b.dz) >= 0.68);
    for (const p of [a, b]) assert.ok(p.open(p.x + p.dx, p.z + p.dz));
  }
  assert.ok(Math.abs(a.dz) < 0.01);
  b.level = 1;
  b.x = a.x;
  separateWalkers([a, b], 0.04);
  assert.equal(b.dx, 0);
  assert.equal(b.dz, 0);
});

test('three walkers targeting the same spot spread apart without moving a seated resident', () => {
  const walkers = [false, true, true].map((mobile) => ({ level: 1, x: 1, z: 1, mobile, open: () => true }));
  for (let i = 0; i < 10; i++) separateWalkers(walkers, 0.05);
  assert.equal(walkers[0].dx, 0);
  for (const [i, a] of walkers.entries())
    for (const b of walkers.slice(i + 1)) assert.ok(Math.hypot(a.dx - b.dx, a.dz - b.dz) > 0.6);
});
