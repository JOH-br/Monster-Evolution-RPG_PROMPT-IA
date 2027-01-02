/**
 * Model gallery (phase 16): the approval screen for the new art. Shows the v2
 * model next to the sculpted one, for every base, stage and part, with the
 * triangle count of each detail level. Open it at gallery.html.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { BASES, BASE_IDS, partsOfSlot, type BaseId, type Genome, type PartSlot } from './data/body';
import { CORE_IDS } from './data/cores';
import { designGenome, slotOrder } from './systems/body';
import { BOSS_CREATURES, BOSS_IDS } from './data/bosses';
import { NPCS } from './data/npcs';
import { mulberry32 } from './core/rng';
import { VILLAGER_FACES } from './render/sculpt/faceGenome';
import type { VillagerId } from './render/sculpt/npcRecipes';
import { genomeOf, hatch } from './systems/monster';
import { CreatureModel } from './render/creatureModel';
import { ativarModelosGlb, desativarModelosGlb, estadoModelos } from './render/glb/glbLibrary';
import { SCULPT_RES, type SculptDetail } from './render/sculpt/sculptModel';
import { EMOTES, EXPRESSIONS, SculptCreature, type EmoteId, type Expression } from './render/sculpt/sculptCreature';
import { acquireNow, release } from './render/sculpt/sculptService';
import { CLIPES, TODOS_OS_CLIPES } from './data/clipes';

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
const discs: THREE.Mesh[] = [];
for (const x of [-1.25, 1.25]) {
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 0.06, 48), new THREE.MeshToonMaterial({ color: x < 0 ? 0x4d4f5c : 0x46557e }));
  disc.position.set(x, 0.03, 0);
  disc.receiveShadow = true;
  scene.add(disc);
  discs.push(disc);
}

interface State {
  base: BaseId;
  stage: number;
  seed: number;
  palette: number;
  core: (typeof CORE_IDS)[number];
  detail: SculptDetail;
  parts: Partial<Record<PartSlot, string>>;
  view: 'comparar' | 'todas' | 'rostos' | 'glb' | 'clipes';
  /** Fase 27: clipe que todos tocam ('' = o jogo escolhe) e o tempo do quadro parado (−1 = tocando, repete). */
  clipe: string;
  clipeT: number;
  /** Rostos: página 0 = monstros sorteados, 1 = moradores e chefes. */
  facePage: number;
  faceSeed: number;
  painel: boolean;
  /** Modelos GLB do Blender ligados (fases 25 e 26); desligado, tudo é esculpido. */
  glb: boolean;
  /** Tudo preto sobre fundo claro: confere se cada base se reconhece pela silhueta. */
  silhueta: boolean;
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
  clipe: '',
  clipeT: -1,
  facePage: 0,
  faceSeed: 7,
  painel: true,
  glb: true,
  silhueta: false,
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
const holder = new THREE.Group();
scene.add(holder);
const tags: HTMLDivElement[] = [];
let info = '';
let lastWide = false;

function rebuild(): void {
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
  faceTiles = [];
  panel.style.display = S.painel ? '' : 'none';
  if (S.view === 'rostos') {
    buildFaceGrid(place);
  } else if (S.view === 'comparar') {
    camera.position.set(-0.9, 1.7, 8.4);
    controls.target.set(-0.9, 0.75, 0);
    const g = genomeFor(S.base);
    const old = new CreatureModel(g, { outline: S.outline });
    old.root.scale.setScalar(0.75);
    place(old.root, -3.6);
    olds.push(old);
    const neu = new SculptCreature(g, { outline: S.outline, role: 'player', detail: S.detail, malha: 'esculpido' });
    neu.wireframe = S.wire;
    place(neu.root, -1.25);
    news.push(neu);
    const glb = new SculptCreature(g, { outline: S.outline, role: 'player', detail: S.detail });
    glb.wireframe = S.wire;
    place(glb.root, 1.25);
    news.push(glb);
    let oldTris = 0;
    old.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry.index) oldTris += m.geometry.index.count / 3;
      else if (m.isMesh) oldTris += m.geometry.attributes.position.count / 3;
    });
    tag('v2', -3.6, false);
    tag('v3 · esculpido', -1.25, false);
    tag(glb.source === 'glb' ? 'v4 · modelo GLB (Blender)' : 'v4 · GLB indisponível (esculpido)', 1.25, true);
    const lv = (Object.keys(SCULPT_RES) as SculptDetail[]).map((d) => {
      const got = acquireNow(g, d);
      release(got.geo);
      return `${d}: ${got.tris.toLocaleString('pt-BR')}`;
    });
    const di = neu.debugInfo();
    const dg = glb.debugInfo();
    info = `v2: ${Math.round(oldTris).toLocaleString('pt-BR')} triângulos\nEsculpido: ${di.tris.toLocaleString('pt-BR')} triângulos · ${di.bones} ossos\nNíveis → ${lv.join(' · ')}\nGLB: ${dg.tris.toLocaleString('pt-BR')} triângulos · ${dg.bones} ossos · ${dg.source}`;
  } else if (S.view === 'clipes') {
    // Fase 27: as 5 bases tocando o mesmo clipe, cada uma com a sua versão dele.
    camera.position.set(0, 2.4, 10.5);
    controls.target.set(0, 0.8, 0);
    BASE_IDS.forEach((b, i) => {
      const x = (i - 2) * 2.2;
      const n = new SculptCreature(genomeFor(b), { outline: S.outline, role: 'player', detail: S.detail });
      n.wireframe = S.wire;
      place(n.root, x, 0);
      news.push(n);
      tag(`${BASES[b].name} · ${n.source === 'glb' ? 'GLB · mixer' : 'esculpido · puro'}`, x, true, 0);
    });
    const c = CLIPES[S.clipe];
    info = c
      ? `Clipe ${c.nome} · ${c.duracao.toFixed(2).replace('.', ',')} s${c.loop ? ' (loop)' : ''}\nEventos: ${
          c.eventos.map((e) => `${e.nome} ${e.t.toFixed(2).replace('.', ',')} s`).join(' · ') || 'nenhum'
        }${S.clipeT >= 0 ? `\nQuadro parado em ${S.clipeT.toFixed(2).replace('.', ',')} s` : ''}`
      : 'Escolha um clipe na lista.';
  } else if (S.view === 'glb') {
    camera.position.set(0, 4.2, 11.5);
    controls.target.set(0, 0.8, -1.2);
    BASE_IDS.forEach((b, i) => {
      const x = (i - 2) * 2.1;
      const g = genomeFor(b);
      const neu = new SculptCreature(g, { outline: S.outline, role: 'player', detail: S.detail });
      neu.wireframe = S.wire;
      place(neu.root, x, 1.2);
      news.push(neu);
      tag(`${BASES[b].name} · ${neu.source === 'glb' ? 'GLB' : 'esculpido'}`, x, true, 1.2);
      const sc = new SculptCreature(g, { outline: S.outline, role: 'player', detail: S.detail, malha: 'esculpido' });
      sc.wireframe = S.wire;
      place(sc.root, x, -3.4);
      news.push(sc);
    });
    const est = estadoModelos();
    info = `Frente: modelos GLB (Blender). Atrás: esculpido.\n${Object.entries(est)
      .map(([k, v]) => `${k}: ${v}`)
      .join('\n')}`;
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

  renderPanel();
}

// ---------- rostos: grade de closes ----------

interface FaceTile {
  model: SculptCreature;
  label: string;
}
let faceTiles: FaceTile[] = [];
const faceCam = new THREE.PerspectiveCamera(30, 1, 0.02, 60);

/** Monstros sorteados (semente fixa: as capturas se repetem), ou todos os moradores e chefes. */
function buildFaceGrid(place: (o: THREE.Object3D, x: number, z?: number) => void): void {
  const list: Array<{ make: () => SculptCreature; label: string }> = [];
  if (S.facePage === 0) {
    const rng = mulberry32(S.faceSeed);
    for (let i = 0; i < 24; i++) {
      const core = CORE_IDS[Math.floor(rng() * CORE_IDS.length)];
      const base = BASE_IDS[Math.floor(rng() * BASE_IDS.length)];
      const m = hatch(core, Math.floor(rng() * 1e6), base, Math.floor(rng() * 3));
      m.merges = Math.floor(rng() * 5);
      const g = genomeOf(m);
      for (const slot of slotOrder) {
        const opts = partsOfSlot(slot).filter((p) => !p.id.match(/Ancestral|mantoGelo|caudaVulcao|asasVazio/));
        if (rng() < 0.5) g.parts[slot] = { id: opts[Math.floor(rng() * opts.length)].id, tier: Math.min(4, g.stage), element: g.parts[slot].element };
      }
      list.push({ make: () => new SculptCreature(g, { role: 'player', detail: S.detail, outline: S.outline }), label: `${m.name} · ${BASES[base].name}` });
    }
  } else {
    for (const id of Object.keys(VILLAGER_FACES) as VillagerId[]) {
      const name = id === 'pipo' ? 'Pipo' : NPCS[id as keyof typeof NPCS].name;
      list.push({
        make: () => {
          const c = new SculptCreature(undefined, { role: 'player', detail: S.detail, outline: S.outline });
          c.setVillager(id);
          return c;
        },
        label: name,
      });
    }
    for (const id of BOSS_IDS) {
      const def = BOSS_CREATURES[id];
      const g = designGenome(def.look, def.body.base, def.body.stage, def.body.parts, 0);
      list.push({ make: () => new SculptCreature(g, { role: 'boss', detail: S.detail, outline: S.outline, aura: 0xb48cff }), label: `Chefe: ${def.name}` });
    }
  }
  list.forEach((it, i) => {
    const model = it.make();
    model.wireframe = S.wire;
    place(model.root, i * 12 - 200, -40);
    news.push(model);
    faceTiles.push({ model, label: it.label });
    const d = document.createElement('div');
    d.className = 'tag face';
    d.textContent = it.label;
    d.dataset.tile = String(i);
    document.body.appendChild(d);
    tags.push(d);
  });
  info = `${faceTiles.length} rostos · ${new Set(news.map((n) => n.debugInfo().face)).size} assinaturas diferentes`;
}

function tileRect(i: number, n: number, w: number, h: number): [number, number, number, number] {
  const x0 = S.painel ? 310 : 0;
  const W = w - x0;
  const cols = Math.ceil(Math.sqrt((n * W) / h));
  const rows = Math.ceil(n / cols);
  const tw = W / cols;
  const th = h / rows;
  return [x0 + (i % cols) * tw, Math.floor(i / cols) * th, tw, th];
}

const faceTmp = new THREE.Vector3();
const faceFwd = new THREE.Vector3();
function renderFaces(w: number, h: number): void {
  renderer.setScissorTest(true);
  renderer.setClearColor(0x141b2c);
  renderer.setViewport(0, 0, w, h);
  renderer.setScissor(0, 0, w, h);
  renderer.clear();
  faceTiles.forEach((t, i) => {
    const [x, y, tw, th] = tileRect(i, faceTiles.length, w, h);
    const r = t.model.faceFocus(faceTmp);
    // A câmera fica de frente para o rosto (um pouco de lado e de cima, como num retrato).
    t.model.root.getWorldDirection(faceFwd);
    faceCam.aspect = tw / th;
    faceCam.position.copy(faceTmp).addScaledVector(faceFwd, r * 6.2);
    faceCam.position.x += r * 1.2;
    faceCam.position.y += r * 0.5;
    faceCam.lookAt(faceTmp.x, faceTmp.y - r * 0.12, faceTmp.z);
    faceCam.updateProjectionMatrix();
    const gy = h - y - th;
    renderer.setViewport(x + 2, gy + 2, tw - 4, th - 4);
    renderer.setScissor(x + 2, gy + 2, tw - 4, th - 4);
    renderer.render(scene, faceCam);
  });
  renderer.setScissorTest(false);
  for (const t of tags) {
    const i = Number(t.dataset.tile);
    const [x, y, tw, th] = tileRect(i, faceTiles.length, w, h);
    t.style.left = `${x + tw / 2}px`;
    t.style.top = `${y + th - 30}px`;
  }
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
        ['glb', 'GLB: 5 bases', S.view === 'glb'],
        ['clipes', 'Clipes: 5 bases', S.view === 'clipes'],
        ['rostos', 'Rostos', S.view === 'rostos' && S.facePage === 0],
        ['moradores', 'Moradores e chefes', S.view === 'rostos' && S.facePage === 1],
      ],
      (v) => {
        if (v === 'rostos' || v === 'moradores') {
          S.view = 'rostos';
          S.facePage = v === 'rostos' ? 0 : 1;
        } else S.view = v as State['view'];
        rebuild();
      },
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
  // Fase 27: qualquer clipe da biblioteca, nas criaturas da vista.
  const clipBox = document.createElement('div');
  clipBox.innerHTML = '<div class="row">Clipe (fase 27)</div>';
  const clipSel = document.createElement('select');
  clipSel.setAttribute('aria-label', 'clipe');
  clipSel.innerHTML =
    `<option value="">o jogo escolhe</option>` + TODOS_OS_CLIPES.map((n) => `<option value="${n}" ${S.clipe === n ? 'selected' : ''}>${n}</option>`).join('');
  clipSel.onchange = () => {
    S.clipe = clipSel.value;
    S.clipeT = -1;
    rebuild();
  };
  clipBox.appendChild(clipSel);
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
  const rollFaces = document.createElement('button');
  rollFaces.className = 'wide';
  rollFaces.textContent = '🎲 Sortear rostos';
  rollFaces.onclick = () => {
    S.faceSeed = Math.floor(Math.random() * 1e6);
    S.view = 'rostos';
    S.facePage = 0;
    rebuild();
  };
  partsBox.appendChild(rollFaces);
  panel.append(
    clipBox,
    partsBox,
    check('Animação de repouso', S.anim, (v) => (S.anim = v)),
    check('Girar sozinho', S.spin, (v) => (S.spin = v)),
    check('Contorno', S.outline, (v) => ((S.outline = v), rebuild())),
    check('Modelos GLB (Blender)', S.glb, (v) => setGlb(v)),
    check('Silhueta', S.silhueta, (v) => (S.silhueta = v)),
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

const SILHUETA = new THREE.MeshBasicMaterial({ color: 0x111111 });
const FUNDO = new THREE.Color(0x1a2338);
const FUNDO_CLARO = new THREE.Color(0xf2efe6);

/** Liga ou desliga os modelos GLB; ao ligar, espera os arquivos e remonta. */
function setGlb(on: boolean): void {
  S.glb = on;
  if (!on) {
    desativarModelosGlb();
    rebuild();
    return;
  }
  void ativarModelosGlb().then(() => rebuild());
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
    for (const n of news) {
      n.fixarClipe(S.clipe || null, S.clipeT);
      // Na grade de rostos cada um olha para a própria câmera de retrato.
      const look = S.view === 'rostos' ? { x: n.root.position.x + 0.5, y: 1.2, z: n.root.position.z + 8 } : lookAt;
      n.animate(dt, { ...IDLE_POSE, speedNorm: S.walk, mood: S.mood, look });
    }
    for (const o of olds) o.animate(dt, { ...IDLE_POSE, speedNorm: S.walk });
  }
  if (S.spin) holder.children.forEach((c) => (c.rotation.y += dt * 0.5));
  controls.update();
  lookAt.x = camera.position.x;
  lookAt.y = camera.position.y;
  lookAt.z = camera.position.z;
  const sil = S.silhueta && S.view !== 'rostos';
  scene.overrideMaterial = sil ? SILHUETA : null;
  scene.background = sil ? FUNDO_CLARO : FUNDO;
  ground.visible = !sil;
  for (const d of discs) d.visible = !sil && S.view === 'comparar';
  if (S.view === 'rostos') {
    renderFaces(w, h);
    requestAnimationFrame(frame);
    return;
  }
  // A grade de rostos deixa o viewport no último quadro: volta para a tela toda.
  renderer.setViewport(0, 0, w, h);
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
    eyes: news.map((n) => n.debugInfo().eyes),
    signatures: news.map((n) => n.debugInfo().face),
    count: news.length,
    faces: news.map((n) => n.debugInfo()),
    clipes: news.map((n) => n.debugInfo().clipe),
    motores: news.map((n) => n.debugInfo().motor),
    sources: news.map((n) => n.source),
    modelos: estadoModelos(),
    // O que está na placa agora (conferência de vazamento na troca de modelo).
    memoria: { ...renderer.info.memory },
  }),
  cam: (x: number, y: number, z: number, ty = 0.75, tx = 0) => {
    camera.position.set(x, y, z);
    controls.target.set(tx, ty, 0);
  },
  set: (patch: Partial<State>) => {
    // Ligar ou desligar o GLB carrega ou solta os modelos (como a caixa do painel).
    const glb = patch.glb !== undefined && patch.glb !== S.glb;
    Object.assign(S, patch);
    if (glb) setGlb(S.glb);
    else rebuild();
  },
};

rebuild();
frame();
if (S.glb) setGlb(true);
