import { separateWalkers } from './traffic.js';
import { morningNeeds } from './routines.js';
import { places } from './places.js';
import * as THREE from 'three';
import { loadAvatar, loadClipSet } from 'rocketbox-threejs';

import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { studioActions } from './studio-actions.js';
import { hallway } from './hallway.js';
import { buildingPlan, center, opposite, residentVisible } from './building.js';
import { street, lobby } from './street.js';
import { apartmentPaths, reversePaths } from './studio-path.js';
import { streetPaths, stops, mark } from './transit.js';
import { furnish } from './furniture.js';

async function start() {
  const [leo, max, mia, male, female] = await Promise.all([
    loadAvatar('./Male_Adult_04.mid.glb', { castShadow: true }),
    loadAvatar('./Male_Adult_01.mid.glb', { castShadow: true }),
    loadAvatar('./Female_Adult_01.mid.glb', { castShadow: true }),
    loadClipSet('./animations/rocketbox-anims-male.glb'),
    loadClipSet('./animations/rocketbox-anims-female.glb'),
  ]);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe1e6e8);
  const rotated = [];
  const template = document.querySelector('.needs');
  const plans = buildingPlan(Number(new URLSearchParams(location.search).get('seed') ?? 42));
  const models = [leo, max, mia];
  scene.add(new THREE.HemisphereLight(0xfffaff, 0xd6d3cf, 1.7));
  const sun = new THREE.DirectionalLight(0xfff6e9, 2.2);
  // Aim toward the open front so bathroom fixtures cannot project into the kitchen.
  sun.position.set(-6, 18, center - 6);
  sun.target.position.z = center;
  scene.add(sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 2048);
  Object.assign(sun.shadow.camera, { left: -21, right: 21, top: 21, bottom: -21, far: 50 });
  sun.shadow.normalBias = 0.004;
  sun.shadow.radius = 4;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xfff7ee, 0.8);
  fill.position.set(1, 0.5, 4);
  scene.add(fill);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const camera = new THREE.PerspectiveCamera(33, 1, 0.1, 310);
  const controls = new OrbitControls(camera, renderer.domElement);

  controls.screenSpacePanning = false;
  controls.minDistance = 2;
  controls.maxDistance = 200;
  controls.maxPolarAngle = Math.PI / 2 - 0.025;
  const chooser = document.querySelector('#unit');
  const canvas = renderer.domElement;
  function buildFloor(plan, index) {
    const level = index + 1;
    const group = new THREE.Group();
    scene.add(group);
    const rows = [new THREE.Group(), new THREE.Group()];
    group.add(...rows);
    const rooms = plan.map((spec) => furnish(rows[+spec.back], spec));
    const core = lobby(group, level);
    rotated.push(rows[1]);
    const floors = [
      ...core.floor,
      ...rooms.map((r) => r.floor),
      ...rows.map((row, i) => hallway(row, rooms.slice(i * 3, i * 3 + 3))),
    ];
    const signs = [];
    rows[1].traverse((part) => {
      if (part.name === 'Unit number') signs.push(part);
    });
    const paths = apartmentPaths(rooms.slice(0, 3), rooms.slice(3), level === 1);
    const reverse = reversePaths(paths);
    const residents = plan.map((spec, i) => {
      const { unit, name, model, back, hue } = spec;

      const avatar = models[model].clone();
      if (hue !== undefined)
        avatar.scene.traverse((part) => {
          if (!part.isSkinnedMesh || !part.material || !/cloth|shirt|body|outfit/i.test(part.material.name)) return;
          part.material = part.material.clone();
          part.material.color.setHSL(hue, 0.48, 0.78, THREE.SRGBColorSpace);
        });
      const carrier = new THREE.Group();
      carrier.add(avatar.scene);
      scene.add(carrier);
      if (back) rotated.push(carrier);
      const panel = template.cloneNode(true);
      panel.querySelector('strong').textContent = name;
      panel.querySelector('small').textContent = 'Apt ' + unit;
      panel.setAttribute('aria-label', name + ' – balance and needs');
      template.before(panel);
      return {
        ...spec,
        levels: morningNeeds(unit, spec.levels),
        carrier,
        level,
        home: level,
        avatar,
        clips: model === 2 ? female : male,
        panel,
        active: false,
        room: rooms[i],
      };
    });
    return {
      group,
      level,
      residents,
      signs,
      floors,
      routes: [paths, reverse],
      ...core,
      transit: [core.lift, ...core.stairs, ...core.entry],
    };
  }
  const levels = plans.map(buildFloor);
  template.remove();
  const people = levels.flatMap((f) => f.residents);
  const { shell, pavement, entrance, reveal, updateDoors, restrooms, refreshments } = street(scene, people[1].room);
  let current = levels[0],
    active = people[1],
    view = 0,
    special = '';
  const outsidePaths = streetPaths();
  const outdoors = {
    level: 0,
    floors: pavement,
    restrooms,
    refreshments,
    routes: [outsidePaths, reversePaths(outsidePaths)],
    transit: [entrance],
    stairs: [],
    entry: [entrance],
  };
  const place = (n) => (n ? levels[n - 1] : outdoors);
  const neighborhood = document.querySelector('#neighborhood');
  canvas.addEventListener('pointerdown', () => {
    neighborhood.open = false;
  });
  const locationLabel = document.querySelector('#location');
  const menu = document.querySelector('#trip-menu');
  menu.onclick = () => menu.hidePopover();
  const travelBar = document.querySelector('#travel');
  const preview = document.querySelector('#places');
  for (const p of places) preview.add(new Option(p.name, p.id));
  preview.addEventListener('change', () => {
    neighborhood.open = false;
    show(0, preview.value);
  });
  const lift = { waiting: new Set() };
  const travelButtons = travelBar.querySelectorAll('[data-trip]');
  function choose(mode) {
    neighborhood.open = false;
    menu.replaceChildren();
    if (mode === 'places') {
      for (const p of places) {
        const button = document.createElement('button');
        button.textContent = p.name;
        button.onclick = () => active.go(0, 'lift', mark(p.x, p.z));
        menu.append(button);
      }
      menu.showPopover();
      return;
    }
    for (let n = 1; n <= levels.length; n++) {
      if (n === active.level) continue;
      const button = document.createElement('button');
      button.textContent = 'Floor ' + n;
      button.onclick = () => active.go(n, mode);
      menu.append(button);
    }
    menu.showPopover();
  }
  function refresh() {
    for (const r of people) {
      r.active = r === active;
      r.panel.hidden = !r.active;
      r.carrier.visible = residentVisible(current.level, r);
    }
    chooser.replaceChildren(new Option(current.level ? 'All units' : 'Street', '0'));
    for (const r of [...people].sort((a, b) => a.unit - b.unit))
      chooser.add(new Option(r.unit + ' · ' + r.name, String(r.unit)));
    chooser.value = String(view);
    menu.hidePopover();
  }
  function nearby(point) {
    return places.find(
      (place) =>
        Math.abs(point.z - center - place.z) < place.width / 2 && Math.abs(point.x - place.x) < place.depth / 2 + 0.55,
    );
  }
  function frame(unit) {
    view = unit;
    const selected = people.find((r) => r.unit === unit);
    if (selected) {
      active = selected;
      special = '';
    }
    for (const sign of current.signs || []) sign.rotation.z = selected?.back ? 0 : Math.PI;
    refresh();
    let direction = new THREE.Vector3(0, 2.7, 1);
    let distance = Math.max(51, 51 / camera.aspect);
    controls.target.set(-0.3, 0.3, center + 1.32);
    const location = active.back ? opposite(active.avatar.scene.position) : active.avatar.scene.position;
    const destination = places.find((p) => p.id === special);
    preview.value = destination?.id || '';
    if (destination) {
      direction.set(-destination.side, 1.55, 0);
      distance = Math.max(destination.depth * 2.8, (destination.width * 2.05) / camera.aspect);
      controls.target.set(destination.x - 0.55 * destination.side, 0.45, center + destination.z);
    } else if (special === 'lobby') {
      direction.set(-1, 1.3, 0);
      distance = Math.max(14, 16 / camera.aspect);
      controls.target.set(9.9, 0.52, center);
    } else if (special === 'park') {
      direction.set(0, 1.6, 1);
      distance = Math.max(53, 47 / camera.aspect);
      controls.target.set(35.8, 0, center + 1.9);
    } else if (!current.level) {
      direction.set(1, 1.42, 0.13);
      distance = Math.max(151, 170 / camera.aspect);
      controls.target.set(26, 1, center + 2);
      if (camera.aspect < 0.95) {
        direction.set(0.08, 1.7, 1);
        distance = Math.max(160, 121 / camera.aspect);
        controls.target.set(17.5, 1, center + 6);
      }
      if (selected) {
        controls.target.copy(location);
        direction.set(location.x > 20 ? -1 : 1, 1.6, 0.36);
        distance = Math.max(21, 24 / camera.aspect);
      }
    } else if (selected) {
      const side = location.z > center ? -1 : 1;
      controls.target.set(Math.round(location.x / 8.2) * 8.2 - 0.3, 0.35, center - side * 5.9);
      if (Math.abs(location.z - center) < 4) controls.target.copy(location);
      direction.set(0, 1.5, side);
      distance = Math.max(17, 21 / camera.aspect);
    }
    reveal(destination || (!current.level && selected && nearby(location)));
    // Fit the whole block on narrow screens without moving past the far plane.
    camera.zoom = Math.min(1, 190 / distance);
    camera.updateProjectionMatrix();
    camera.position.copy(controls.target).add(direction.setLength(Math.min(distance, 190)));
    controls.update();
  }
  function show(level, mode = '', follow = false) {
    current = place(level);
    special = mode;
    shell.visible = !level;
    const venue = places.find((p) => p.id === mode);
    const focusX = venue ? venue.x : level ? 0 : mode === 'park' ? 34 : 12;
    const overview = !level && !mode && !follow;
    const extent = overview ? 55 : 21;
    Object.assign(sun.shadow.camera, {
      left: -extent,
      right: extent,
      top: extent,
      bottom: -extent,
      far: overview ? 145 : 50,
    });
    sun.shadow.camera.updateProjectionMatrix();
    sun.target.position.set(overview ? 20 : focusX, 0, center + (venue?.z || 0));
    sun.position
      .set(-6, 18, -6)
      .multiplyScalar(overview ? 3.5 : 1)
      .add(sun.target.position);
    for (const floor of levels) floor.group.visible = floor === current;
    if (!follow && level && !mode && active.level !== level)
      active =
        people.find((r) => r.level === level && r.unit === 100 * level + 2) ||
        people.find((r) => r.level === level) ||
        active;
    for (const button of document.querySelectorAll('[data-level]'))
      button.setAttribute(
        'aria-pressed',
        String(Number(button.dataset.level) === level && (button.dataset.mode || '') === mode),
      );
    frame(0);
  }
  function follow(r) {
    if (!r.active) return;
    show(r.level, '', true);
    frame(r.unit);
  }
  function focusResident(r) {
    active = r;
    if (r.level !== current.level) show(r.level, '', true);
    frame(r.unit);
  }
  function arrived(r) {
    if (r.active && r.level && current.level && view === r.unit) {
      // Keep the same camera orientation over the common stair landing.
      current = place(r.level);
      for (const floor of levels) floor.group.visible = floor === current;
      for (const button of document.querySelectorAll('[data-level]'))
        button.setAttribute('aria-pressed', String(Number(button.dataset.level) === r.level && !button.dataset.mode));
      refresh();
    } else if (r.active && view === r.unit) follow(r);
  }
  const started = performance.now();
  for (const r of people) {
    const building = {
      started,
      texting: male.clipFor('phone_text', max),
      paths: place(r.home).routes[+r.back],
      place,
      people: () => people,
      view: () => current.level,
      focus: focusResident,
      lift,
      choose,
      follow,
      arrived,
    };
    r.update = studioActions(r.avatar, r.clips, r.room, camera, canvas, building, r);
  }
  const walkers = people.map(() => ({}));
  function update(dt) {
    for (const r of people) r.carrier.position.set(0, 0, 0);
    // Animation and inverse kinematics run in studio-local coordinates.
    // Restore the opposite wing's half-turn before picking and rendering.
    for (const group of rotated) {
      group.position.set(0, 0, 0);
      group.rotation.y = 0;
    }
    for (const r of people) {
      if (r.active || r.level === current.level || r.locked || r.pose === 'moving' || !dt) {
        r.update(dt);
      } else {
        r.elapsed = (r.elapsed || 0) + dt;
        if (r.elapsed >= 0.1) {
          r.update(r.elapsed);
          r.elapsed = 0;
        }
      }
    }
    for (const group of rotated) {
      group.position.set(-0.6, 0, 2 * center);
      group.rotation.y = Math.PI;
    }
    const positions = [[], []];
    for (const [i, r] of people.entries()) {
      const p = r.back ? opposite(r.avatar.scene.position) : r.avatar.scene.position;
      const w = walkers[i];
      w.x = p.x;
      w.z = p.z;
      w.level = r.level;
      w.open = place(r.level).routes[0].open;
      w.mobile = (r.pose === 'moving' || r.pose === 'walk') && w.open(p.x, p.z);
    }
    separateWalkers(walkers, dt);
    for (const [i, w] of walkers.entries()) {
      const carrier = people[i].carrier;
      carrier.visible = residentVisible(current.level, people[i]);
      carrier.position.x += w.dx;
      carrier.position.z += w.dz;
      if (w.level <= 1) positions[w.level].push({ x: w.x + w.dx, z: w.z + w.dz - center });
    }
    updateDoors(positions[0], positions[1], dt);
    if (travelButtons[0].disabled !== !!active.locked) {
      for (const button of travelButtons) button.disabled = !!active.locked;
    }
    const label = active.name + ' · ' + (active.activity || (active.level ? 'Floor ' + active.level : 'Outside'));
    if (locationLabel.textContent !== label) locationLabel.textContent = label;
    if (view === active.unit && active.pose === 'moving') {
      const p = active.back ? opposite(active.avatar.scene.position) : active.avatar.scene.position.clone();
      p.y = Math.max(0, p.y) + 0.6;
      if (!current.level) {
        reveal(nearby(p));
        sun.target.position.z = p.z;
        sun.position.z = p.z - 6;
        sun.target.position.x = p.x;
        sun.position.x = p.x - 6;
      }
      const delta = p.sub(controls.target).multiplyScalar(1 - Math.exp(-4 * dt));
      controls.target.add(delta);
      camera.position.add(delta);
    }
  }
  document.querySelector('#residents').addEventListener('click', (e) => {
    if (e.target.dataset.level) {
      neighborhood.open = false;
      show(Number(e.target.dataset.level), e.target.dataset.mode);
    }
  });
  travelBar.addEventListener('click', (e) => {
    const action = e.target.dataset.trip;
    if (!action || active.locked) return;
    neighborhood.open = false;
    if (action === 'places') choose(action);
    if (action === 'outside') active.go(0, 'lift', stops.sidewalk);
    if (action === 'park') active.go(0, 'lift', mark(35));
    if (action === 'lobby') active.go(1, 'lift', stops.lobby);
    if (action === 'home') {
      const home = new THREE.Vector3(active.offset, 0, 0.25);
      active.go(active.home, 'lift', active.back ? opposite(home) : home);
    }
  });
  chooser.addEventListener('change', () => {
    neighborhood.open = false;
    const selected = people.find((r) => r.unit === Number(chooser.value));
    if (selected) focusResident(selected);
    else show(current.level);
  });
  function resize() {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    frame(view);
  }
  document.getElementById('status').replaceWith(canvas);
  update(0);
  show(1);
  resize();
  window.addEventListener('resize', resize);
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = THREE.MathUtils.clamp((now - last) / 1000, 0, 0.1);
    last = now;
    update(dt);
    renderer.render(scene, camera);
  });
}

start().catch((error) => {
  console.error(error);
  const status = document.getElementById('status');
  if (status) status.textContent = 'Could not load the 3D scene. Check WebGL and the avatar files.';
});
