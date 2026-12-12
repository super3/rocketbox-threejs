import * as THREE from 'three';
import { loadAvatar, loadClipSet } from 'rocketbox-threejs';

import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { studioActions } from './studio-actions.js';
import { hallway } from './hallway.js';
import { buildingPlan, center, opposite } from './building.js';
import { street, lobby } from './street.js';
import { apartmentPaths, reversePaths } from './studio-path.js';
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
  const shell = street(scene);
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
  const camera = new THREE.PerspectiveCamera(33, 1, 0.1, 210);
  const controls = new OrbitControls(camera, renderer.domElement);

  controls.screenSpacePanning = false;
  controls.minDistance = 2;
  controls.maxDistance = 170;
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
    const { floor, lift, stairs } = lobby(group, level);
    const floors = [floor, ...rooms.map(r => r.floor), ...rows.map((row, i) => hallway(row, rooms.slice(i * 3, i * 3 + 3)))];
    const signs = [];
    rows[1].traverse(part => {
      if (part.name === 'Unit number') signs.push(part);
    });
    const paths = apartmentPaths(rooms.slice(0, 3), rooms.slice(3));
    const reverse = reversePaths(paths);
    const residents = plan.map((spec, i) => {
      const { unit, name, model, back, hue } = spec;
      const row = rows[+back];
      const avatar = models[model].clone();
      if (hue !== undefined) avatar.scene.traverse((part) => {
        if (!part.isSkinnedMesh || !part.material || !/cloth|shirt|body|outfit/i.test(part.material.name)) return;
        part.material = part.material.clone();
        part.material.color.setHSL(hue, 0.48, 0.78, THREE.SRGBColorSpace);
      });
      row.add(avatar.scene);
      const panel = template.cloneNode(true);
      panel.querySelector('strong').textContent = name;
      panel.querySelector('small').textContent = 'Apt ' + unit;
      panel.setAttribute('aria-label', name + ' – balance and needs');
      template.before(panel);
      return { ...spec, avatar, clips: model === 2 ? female : male, panel, active: false, room: rooms[i], row };
    });
    const building = {
      texting: male.clipFor('phone_text', max), residents, floors, focus: frame, transit: [lift, ...stairs],
      changeFloor: (part) => show(part === lift ? level % 3 + 1 : level === 3 ? 2 : level + 1),
    };
    for (const r of residents) {
      r.update = studioActions(r.avatar, r.clips, r.room, camera, canvas, { ...building, paths: r.back ? reverse : paths }, r);
    }
    const rear = rows[1];
    // Pose solvers use the original studio coordinates. Apply the half-turn
    // to the whole row for rendering and picking, including carried objects.
    function update(dt) {
      rear.position.set(0, 0, 0);
      rear.rotation.y = 0;
      for (const r of residents) r.update(dt);
      rear.position.set(-0.6, 0, 2 * center);
      rear.rotation.y = Math.PI;
    }
    update(0);
    return { group, residents, update, signs, selected: residents[1] };
  }
  const levels = plans.map(buildFloor);
  template.remove();
  let current, view = 0;
  function frame(unit) {
    view = unit;
    const selected = current?.residents.find(r => r.unit === unit);
    if (selected) current.selected = selected;
    if (current) for (const sign of current.signs) sign.rotation.z = selected?.back ? 0 : Math.PI;
    for (const floor of levels) for (const r of floor.residents) {
      r.active = current === floor && r === floor.selected;
      r.panel.hidden = !r.active;
    }
    chooser.value = String(unit);
    let direction = new THREE.Vector3(0, 2.7, 1);
    let distance = Math.max(47, 51 / camera.aspect);
    controls.target.set(-0.3, 0.3, center + 0.45);
    if (!current) {
      direction.set(1, 0.61, 0.82);
      distance = Math.max(51, 72 / camera.aspect);
      controls.target.set(3, 2.9, center);
    } else if (selected) {
      const p = selected.avatar.scene.position;
      const location = selected.back ? opposite(p) : p;
      const side = location.z > center ? -1 : 1;
      controls.target.set(Math.round(location.x / 8.2) * 8.2 - 0.3, 0.35, center - side * 5.9);
      if (Math.abs(location.z - center) < 4) controls.target.copy(location);
      direction.set(0, 1.5, side);
      distance = Math.max(17, 21 / camera.aspect);
    }
    camera.position.copy(controls.target).add(direction.setLength(distance));
    controls.update();
  }
  function show(level) {
    current = levels[level - 1];
    shell.visible = !current;
    for (const floor of levels) {
      floor.group.visible = floor === current;
      floor.group.matrixWorldAutoUpdate = floor === current;
    }
    for (const button of document.querySelectorAll('[data-level]'))
      button.setAttribute('aria-pressed', String(Number(button.dataset.level) === level));
    chooser.hidden = !current;
    chooser.replaceChildren(new Option('All units', '0'));
    if (current) for (const r of [...current.residents].sort((a, b) => a.unit - b.unit))
      chooser.add(new Option(r.unit + ' · ' + r.name, String(r.unit)));
    frame(0);
  }
  document.querySelector('#residents').addEventListener('click', (e) => {
    if (e.target.dataset.level) show(Number(e.target.dataset.level));
  });
  chooser.addEventListener('change', () => frame(Number(chooser.value)));
  function resize() {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    frame(view);
  }
  renderer.setSize(innerWidth, innerHeight);
  document.getElementById('status').replaceWith(canvas);
  show(1);
  resize();
  window.addEventListener('resize', resize);
  let last = performance.now();
  let background = 0;
  renderer.setAnimationLoop((now) => {
    const dt = THREE.MathUtils.clamp((now - last) / 1000, 0, 0.1);
    last = now;
    background += dt;
    current?.update(dt);
    if (background >= 0.1) {
      for (const floor of levels) if (floor !== current) floor.update(background);
      background = 0;
    }
    renderer.render(scene, camera);
  });
}

start().catch((error) => {
  console.error(error);
  const status = document.getElementById('status');
  if (status) status.textContent = 'Could not load the 3D scene. Check WebGL and the avatar files.';
});
