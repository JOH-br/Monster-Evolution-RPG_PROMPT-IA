/**
 * Model gallery (phase 16): the approval screen for the new art. Shows the v2
 * model next to the sculpted one, for every base, stage and part, with the
 * triangle count of each detail level. Open it at gallery.html.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { BASES, BASE_IDS, partsOfSlot, type BaseId, type Genome, type PartSlot } from './data/body';
import { CORE_IDS } from './data/cores';
import { slotOrder } from './systems/body';
import { genomeOf, hatch } from './systems/monster';
import { CreatureModel } from './render/creatureModel';
import { loadBipedGlb } from './render/bipedGlb';
import { SCULPT_RES, type SculptDetail } from './render/sculpt/sculptModel';
import { EMOTES, EXPRESSIONS, SculptCreature, type EmoteId, type Expression } from './render/sculpt/sculptCreature';
import { acquireNow, release } from './render/sculpt/sculptService';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const panel = document.getElementById('panel') as HTMLDivElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a2338);
scene.fog = new THREE.Fog(0x1a2338, 12, 30);
const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 100);
camera.position.set(0, 1.6, 5.2);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0.75, 0);
controls.enableDamping = true;
controls.minDistance = 1.2;
controls.maxDistance = 14;

scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x4a3b2a, 1.25));
const sun = new THREE.DirectionalLight(0xfff3e0, 2.4);
sun.position.set(3, 6, 4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = sun.shadow.camera.bottom = -6;
sun.shadow.camera.right = sun.shadow.camera.top = 6;
sun.shadow.bias = -0.0004;
scene.add(sun);
const ground = new THREE.Mesh(new THREE.CircleGeometry(14, 64), new THREE.MeshToonMaterial({ color: 0x3d5a3a }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
for (const x of [-1.25, 1.25]) {
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 0.06, 48), new THREE.MeshToonMaterial({ color: x < 0 ? 0x4d4f5c : 0x46557e }));
  disc.position.set(x, 0.03, 0);
  disc.receiveShadow = true;
  scene.add(disc);
}

interface State {
  base: BaseId;
  stage: number;
  seed: number;
  palette: number;
  core: (typeof CORE_IDS)[number];
  detail: SculptDetail;
  parts: Partial<Record<PartSlot, string>>;
  view: 'comparar' | 'todas';
  wire: boolean;
  anim: boolean;
  spin: boolean;
  outline: boolean;
  mood: Expression;
  walk: number;
}
const S: State = {
  base: 'bipede',
  stage: 3,
  seed: 11,
  palette: 0,
  core: 'rubro',
  detail: 'alto',
  parts: {},
  view: 'comparar',
  wire: false,
  anim: true,
  spin: false,
  outline: true,
  mood: 'neutro',
  walk: 0,
};

function genomeFor(base: BaseId, stage = S.stage): Genome {
  const m = hatch(S.core, S.seed, base, S.palette);
  m.merges = stage - 1;
  const g = genomeOf(m);
  for (const slot of slotOrder) {
    const id = S.parts[slot];
    if (id) g.parts[slot] = { id: id as never, tier: Math.min(4, stage), element: g.parts[slot].element };
  }
  return g;
}

let olds: CreatureModel[] = [];
let news: SculptCreature[] = [];
let glbPreview: THREE.Object3D | null = null;
let previewRequest = 0;
const holder = new THREE.Group();
scene.add(holder);
const tags: HTMLDivElement[] = [];
let info = '';
let lastWide = false;

function rebuild(): void {
  const request = ++previewRequest;
  if (glbPreview) {
    holder.remove(glbPreview);
    disposeObject(glbPreview);
    glbPreview = null;
  }
  for (const o of olds) o.dispose();
  for (const n of news) n.dispose();
  holder.clear();
  olds = [];
  news = [];
  for (const t of tags.splice(0)) t.remove();
  const place = (o: THREE.Object3D, x: number, z = 0) => {
    o.position.x = x;
    o.position.z = z;
    holder.add(o);
  };
  const wide = S.view === 'todas';
  if (wide !== lastWide) {
    lastWide = wide;
    camera.position.set(0, wide ? 2.6 : 1.6, wide ? 9.5 : 5.2);
    controls.target.set(0, 0.7, 0);
  }
  if (S.view === 'comparar') {
    camera.position.set(1.25, 1.6, 7.2);
    controls.target.set(1.25, 0.7, 0);
    const g = genomeFor(S.base);
    const old = new CreatureModel(g, { outline: S.outline });
    place(old.root, -1.25);
    olds.push(old);
    const neu = new SculptCreature(g, { outline: S.outline, role: 'player', detail: S.detail });
    neu.wireframe = S.wire;
    place(neu.root, 1.25);
    news.push(neu);
    if (S.base === 'bipede') {
      loadBipedGlb().then((model) => {
        if (request !== previewRequest) {
          disposeObject(model.root);
          return;
        }
        model.root.scale.setScalar(1.15);
        model.root.position.set(3.75, 0, 0);
        holder.add(model.root);
        glbPreview = model.root;
        tag('Piloto GLB (Bípede)', 3.75, true);
      }).catch((error) => {
        console.warn('Não foi possível carregar o piloto GLB do Bípede.', error);
      });
    }
    let oldTris = 0;
    old.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry.index) oldTris += m.geometry.index.count / 3;
      else if (m.isMesh) oldTris += m.geometry.attributes.position.count / 3;
    });
    tag('Antes (v2)', -1.25, false);
    tag('Depois (v3 · esculpido)', 1.25, true);
    const lv = (Object.keys(SCULPT_RES) as SculptDetail[]).map((d) => {
      const got = acquireNow(g, d);
      release(got.geo);
      return `${d}: ${got.tris.toLocaleString('pt-BR')}`;
    });
    const di = neu.debugInfo();
    info = `Antes: ${Math.round(oldTris).toLocaleString('pt-BR')} triângulos\nDepois: ${di.tris.toLocaleString('pt-BR')} triângulos · ${di.bones} ossos\nNíveis → ${lv.join(' · ')}`;
  } else {
    BASE_IDS.forEach((b, i) => {
      const x = (i - 2) * 1.55;
      const g = genomeFor(b);
      const neu = new SculptCreature(g, { outline: S.outline, role: 'player', detail: S.detail });
      neu.wireframe = S.wire;
      place(neu.root, x, 0.4);
      news.push(neu);
      const old = new CreatureModel(g, { outline: S.outline });
      old.root.scale.setScalar(0.6);
      place(old.root, x, -1.6);
      olds.push(old);
      tag(BASES[b].name, x, true, 0.4);
    });
    info = 'Fileira da frente: novos modelos.\nAtrás, menores: os modelos da v2.';
  }

  function disposeObject(object: THREE.Object3D): void {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    object.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      geometries.add(mesh.geometry);
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (material) materials.add(material);
      }
    });
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
  }
  renderPanel();
}

function tag(text: string, x: number, isNew: boolean, z = 0): void {
  const d = document.createElement('div');
  d.className = `tag${isNew ? ' new' : ''}`;
  d.textContent = text;
  d.dataset.x = String(x);
  d.dataset.z = String(z);
  document.body.appendChild(d);
  tags.push(d);
}

function btns(label: string, items: Array<[string, string, boolean]>, on: (v: string) => void): HTMLElement {
  const wrap = document.createElement('div');
  wrap.innerHTML = `<div class="row">${label}</div>`;
  const row = document.createElement('div');
  row.className = 'btns';
  for (const [v, text, pressed] of items) {
    const b = document.createElement('button');
    b.textContent = text;
    b.dataset.v = v;
    b.setAttribute('aria-pressed', String(pressed));
    b.onclick = () => on(v);
    row.appendChild(b);
  }
  wrap.appendChild(row);
  return wrap;
}

function check(text: string, value: boolean, on: (v: boolean) => void): HTMLElement {
  const l = document.createElement('label');
  l.className = 'chk';
  const c = document.createElement('input');
  c.type = 'checkbox';
  c.checked = value;
  c.onchange = () => on(c.checked);
  l.append(c, document.createTextNode(text));
  return l;
}

function renderPanel(): void {
  panel.innerHTML = '<h1>Galeria de modelos</h1><p>Fase 16 · antes e depois. Arraste para girar, role para aproximar.</p>';
  panel.append(
    btns(
      'Vista',
      [
        ['comparar', 'Comparar', S.view === 'comparar'],
        ['todas', 'Todas as bases', S.view === 'todas'],
      ],
      (v) => ((S.view = v as State['view']), rebuild()),
    ),
    btns(
      'Base',
      BASE_IDS.map((b) => [b, BASES[b].name, b === S.base]),
      (v) => ((S.base = v as BaseId), (S.view = 'comparar'), rebuild()),
    ),
    btns(
      'Estágio',
      [1, 2, 3, 4, 5].map((n) => [String(n), String(n), n === S.stage]),
      (v) => ((S.stage = Number(v)), rebuild()),
    ),
    btns(
      'Detalhe',
      (Object.keys(SCULPT_RES) as SculptDetail[]).map((d) => [d, d, d === S.detail]),
      (v) => ((S.detail = v as SculptDetail), rebuild()),
    ),
    btns(
      'Paleta',
      [0, 1, 2].map((n) => [String(n), String(n + 1), n === S.palette]),
      (v) => ((S.palette = Number(v)), rebuild()),
    ),
    btns(
      'Núcleo',
      CORE_IDS.map((c) => [c, c, c === S.core]),
      (v) => ((S.core = v as State['core']), rebuild()),
    ),
  );
  panel.append(
    btns(
      'Expressão',
      EXPRESSIONS.map((e) => [e, e, e === S.mood]),
      (v) => ((S.mood = v as Expression), renderPanel()),
    ),
    btns(
      'Movimento',
      [
        ['0', 'Parado', S.walk === 0],
        ['1', 'Andando', S.walk === 1],
        ['1.8', 'Correndo', S.walk === 1.8],
      ],
      (v) => ((S.walk = Number(v)), renderPanel()),
    ),
    btns(
      'Ações e emotes',
      [
        ['atacar', '⚔️ Atacar', false],
        ['dor', '💥 Levar golpe', false],
        ['festa', '✨ Comemorar', false],
        ...(Object.keys(EMOTES) as EmoteId[]).map((id) => [id, `${EMOTES[id].icon} ${EMOTES[id].name}`, false] as [string, string, boolean]),
      ],
      (v) => {
        for (const n of news) {
          if (v === 'atacar') n.attack();
          else if (v === 'dor') n.hurt();
          else if (v === 'festa') n.celebrate();
          else n.playEmote(v as EmoteId);
        }
      },
    ),
  );
  const partsBox = document.createElement('div');
  partsBox.innerHTML = '<div class="row">Partes</div>';
  for (const slot of slotOrder) {
    const sel = document.createElement('select');
    sel.setAttribute('aria-label', slot);
    sel.innerHTML =
      `<option value="">${slot}: da espécie</option>` +
      partsOfSlot(slot)
        .map((p) => `<option value="${p.id}" ${S.parts[slot] === p.id ? 'selected' : ''}>${slot}: ${p.name}</option>`)
        .join('');
    sel.onchange = () => {
      S.parts[slot] = sel.value || undefined;
      rebuild();
    };
    sel.style.marginTop = '4px';
    partsBox.appendChild(sel);
  }
  const roll = document.createElement('button');
  roll.className = 'wide';
  roll.textContent = '🎲 Sortear monstro';
  roll.onclick = () => {
    S.seed = Math.floor(Math.random() * 1e6);
    S.parts = {};
    for (const slot of slotOrder) {
      const list = partsOfSlot(slot).filter((p) => !p.id.match(/Ancestral|mantoGelo|caudaVulcao|asasVazio/));
      if (Math.random() < 0.7) S.parts[slot] = list[Math.floor(Math.random() * list.length)].id;
    }
    rebuild();
  };
  partsBox.appendChild(roll);
  panel.append(
    partsBox,
    check('Animação de repouso', S.anim, (v) => (S.anim = v)),
    check('Girar sozinho', S.spin, (v) => (S.spin = v)),
    check('Contorno', S.outline, (v) => ((S.outline = v), rebuild())),
    check('Malha (wireframe)', S.wire, (v) => {
      S.wire = v;
      for (const n of news) n.wireframe = v;
    }),
  );
  const st = document.createElement('div');
  st.className = 'stats';
  st.id = 'stats';
  st.textContent = info;
  panel.appendChild(st);
}

const IDLE_POSE = { speedNorm: 0, grounded: true, swimming: false, landed: false };
/** The monsters look at the camera, like posing for a photo. */
const lookAt = { x: 0, y: 0, z: 0 };
const clock = new THREE.Clock();
const tmp = new THREE.Vector3();
function frame(): void {
  const dt = Math.min(0.05, clock.getDelta());
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  if (S.anim) {
    for (const n of news) n.animate(dt, { ...IDLE_POSE, speedNorm: S.walk, mood: S.mood, look: lookAt });
    for (const o of olds) o.animate(dt, { ...IDLE_POSE, speedNorm: S.walk });
  }
  if (S.spin) holder.children.forEach((c) => (c.rotation.y += dt * 0.5));
  controls.update();
  lookAt.x = camera.position.x;
  lookAt.y = camera.position.y;
  lookAt.z = camera.position.z;
  renderer.render(scene, camera);
  for (const t of tags) {
    tmp.set(Number(t.dataset.x), 0, Number(t.dataset.z)).project(camera);
    t.style.left = `${(tmp.x * 0.5 + 0.5) * w}px`;
    t.style.top = `${(-tmp.y * 0.5 + 0.5) * h + 8}px`;
  }
  requestAnimationFrame(frame);
}

// Debug hook for the automated checks.
(window as unknown as { __gallery: unknown }).__gallery = {
  state: () => ({
    ...S,
    tris: news.map((n) => n.debugInfo().tris),
    bones: news.map((n) => n.debugInfo().bones),
    eyes: news.map(() => 2),
    count: news.length,
    faces: news.map((n) => n.debugInfo()),
  }),
  cam: (x: number, y: number, z: number, ty = 0.75, tx = 0) => {
    camera.position.set(x, y, z);
    controls.target.set(tx, ty, 0);
  },
  set: (patch: Partial<State>) => {
    Object.assign(S, patch);
    rebuild();
  },
};

rebuild();
frame();
