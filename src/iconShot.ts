/**
 * App icon renderer (phase 21, dev only: not part of the build). Run `npx vite` and open
 * /icon.html?base=bipede&core=rubro&seed=3&stage=2: it draws one sculpted monster on a
 * transparent 1024 px canvas; a script composes the exe, Android and web icons from it.
 */
import * as THREE from 'three';
import { BASE_IDS, type BaseId } from './data/body';
import { CORE_IDS } from './data/cores';
import { genomeOf, hatch } from './systems/monster';
import { SculptCreature } from './render/sculpt/sculptCreature';

const q = new URLSearchParams(location.search);
const base = (BASE_IDS as readonly string[]).includes(q.get('base') ?? '') ? (q.get('base') as BaseId) : 'bipede';
const core = (CORE_IDS as readonly string[]).includes(q.get('core') ?? '') ? (q.get('core') as (typeof CORE_IDS)[number]) : 'rubro';
const seed = Number(q.get('seed') ?? 3);
const stage = Number(q.get('stage') ?? 2);
const palette = Number(q.get('palette') ?? 1);
const mood = q.get('mood') ?? 'feliz';
/** 'corpo' frames the whole monster, 'cabeca' the head and shoulders. */
const frame = q.get('frame') ?? 'cabeca';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(1024, 1024, false);
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
scene.add(new THREE.HemisphereLight(0xdff0ff, 0x5a4630, 1.5));
const sun = new THREE.DirectionalLight(0xfff3e0, 2.6);
sun.position.set(2.5, 5, 5);
scene.add(sun);
const rim = new THREE.DirectionalLight(0x9fe8ff, 1.4);
rim.position.set(-4, 3, -3);
scene.add(rim);

const m = hatch(core, seed, base, palette);
m.merges = stage - 1;
const creature = new SculptCreature(genomeOf(m), { outline: true, role: 'player', detail: 'alto' });
creature.root.rotation.y = -0.45;
scene.add(creature.root);

const look = { x: 0, y: 1.2, z: 6 };
const pose = { speedNorm: 0, grounded: true, swimming: false, landed: false, look, mood };
let frames = 0;
function fit(): void {
  const box = new THREE.Box3().setFromObject(creature.root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  let r = Math.max(size.x, size.y, size.z) * 0.5;
  if (frame === 'cabeca') {
    center.y = box.max.y - size.y * 0.36;
    r = Math.max(size.y * 0.4, size.x * 0.46);
  }
  const dist = (r / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.08;
  camera.position.set(center.x + dist * 0.12, center.y + dist * 0.18, center.z + dist);
  camera.lookAt(center.x, center.y, center.z);
}
function tick(): void {
  creature.animate(1 / 60, pose);
  frames++;
  if (frames % 10 === 0) fit();
  renderer.render(scene, camera);
  const info = creature.debugInfo();
  (window as unknown as { __ready: boolean }).__ready = frames > 90 && info.shown === info.detail;
  requestAnimationFrame(tick);
}
tick();
