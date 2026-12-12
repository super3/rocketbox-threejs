import * as THREE from 'three';
import { loadAvatar, loadClipSet } from 'rocketbox-threejs';

import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { studioActions } from './studio-actions.js';
import { furnish } from './furniture.js';

async function start() {
  const [avatar, clips] = await Promise.all([
    loadAvatar('./Male_Adult_01.mid.glb', { castShadow: true }),
    loadClipSet('./animations/rocketbox-anims-male.glb'),
  ]);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe1e6e8);
  const furniture = furnish(scene);
  scene.add(avatar.scene, new THREE.HemisphereLight(0xfffaff, 0xd6d3cf, 1.7));

  const sun = new THREE.DirectionalLight(0xfff6e9, 2.2);
  // Aim toward the open front so bathroom fixtures cannot project into the kitchen.
  sun.position.set(-2.5, 7, -1.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, far: 15 });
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
  const camera = new THREE.PerspectiveCamera(33, 1, 0.1, 60);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(-0.3, 0.22, 0.02);
  controls.screenSpacePanning = false;
  controls.minDistance = 2;
  controls.maxDistance = 55;
  controls.maxPolarAngle = Math.PI / 2 - 0.025;
  camera.position.copy(controls.target).add(new THREE.Vector3(0.16, 0.91, 1));
  function resize() {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    const distance = Math.max(13.6, 18.7 / camera.aspect);
    camera.position.sub(controls.target).setLength(distance).add(controls.target);
    controls.update();
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);
  document.getElementById('status').replaceWith(renderer.domElement);
  const update = studioActions(avatar, clips, furniture, camera, renderer.domElement);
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
