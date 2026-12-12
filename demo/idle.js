import * as THREE from 'three';
import { loadAvatar, loadClipSet } from 'rocketbox-threejs';

import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { studioActions } from './studio-actions.js';
import { hallway } from './hallway.js';
import { apartmentPaths } from './studio-path.js';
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
  const rooms = [-8.2, 0, 8.2].map((x) => furnish(scene, x));
  const building = {
    texting: male.clipFor('phone_text', max),
    paths: apartmentPaths(rooms),
    floors: [...rooms.map((r) => r.floor), hallway(scene, rooms)],
  };
  const template = document.querySelector('.needs');
  const residents = [leo, max, mia].map((avatar, i) => {
    const panel = template.cloneNode(true);
    const name = ['Leo', 'Max', 'Mia'][i];
    panel.querySelector('strong').textContent = name;
    panel.querySelector('small').textContent = 'Apt ' + (101 + i);
    panel.setAttribute('aria-label', name + ' – balance and needs');
    template.before(panel);
    scene.add(avatar.scene);
    return { unit: 101 + i, avatar, clips: i === 2 ? female : male, panel, active: i === 1, room: rooms[i] };
  });
  template.remove();
  building.residents = residents;
  building.focus = frame;
  scene.add(new THREE.HemisphereLight(0xfffaff, 0xd6d3cf, 1.7));
  const sun = new THREE.DirectionalLight(0xfff6e9, 2.2);
  // Aim toward the open front so bathroom fixtures cannot project into the kitchen.
  sun.position.set(-5, 14, -3.8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, far: 36 });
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
  let view = 0;
  function frame(unit) {
    view = unit;
    const selected = residents.find((r) => r.unit === unit);
    if (selected)
      for (const r of residents) {
        r.active = r === selected;
        r.panel.hidden = !r.active;
      }
    for (const button of document.querySelectorAll('[data-unit]'))
      button.setAttribute('aria-pressed', String(Number(button.dataset.unit) === unit));
    const center = selected ? selected.avatar.scene.position.x : 0;
    const closest = rooms.reduce((a, b) => (Math.abs(a.offset - center) < Math.abs(b.offset - center) ? a : b));
    controls.target.set(closest.offset - 0.3, 0.35, 0.82);
    const distance = selected ? Math.max(16.5, 18 / camera.aspect) : Math.max(18, 48 / camera.aspect);
    camera.position.copy(controls.target).add(new THREE.Vector3(0, 1.25, 1).setLength(distance));
    controls.update();
  }
  document.querySelector('#residents').addEventListener('click', (e) => {
    if (e.target.dataset.unit) frame(Number(e.target.dataset.unit));
  });
  function resize() {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    frame(view);
  }

  document.getElementById('status').replaceWith(renderer.domElement);
  for (const r of residents)
    r.update = studioActions(r.avatar, r.clips, r.room, camera, renderer.domElement, building, r);
  resize();
  window.addEventListener('resize', resize);
  const update = (dt) => {
    for (const r of residents) r.update(dt);
  };
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    update(THREE.MathUtils.clamp((now - last) / 1000, 0, 0.1));
    last = now;
    renderer.render(scene, camera);
  });
}

start().catch((error) => {
  console.error(error);
  document.getElementById('status').textContent = 'Could not load the 3D scene. Check WebGL and the avatar files.';
});
