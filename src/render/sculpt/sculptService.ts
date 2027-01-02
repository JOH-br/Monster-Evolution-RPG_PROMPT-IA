/**
 * Shared, cached monster geometry (phase 17). Same genome + detail = same
 * geometry, shared by every monster that wears it (a herd of one species costs
 * one mesh). Heavy meshing runs in a Worker; without one (old WebViews, file://
 * limits) jobs run on the main thread, one per frame.
 */
import * as THREE from 'three';
import type { Genome } from '../../data/body';
import { appendMesh, emptyMesh, sculpt, tube } from './field';
import { recipe, type SculptSpec } from './recipes';

// Médio em 43 (era 44): o rosto único (bochechas, focinho, órbitas) somou uns 40 triângulos e a Nuvem 5 passava dos 7200.
export const SCULPT_RES = { alto: 56, medio: 43, baixo: 32, longe: 20 } as const;
export type SculptDetail = keyof typeof SCULPT_RES;
/** Lados dos tubos por nível (0 = o que a receita pede; 8 no alto, para o chefe caber no orçamento). */
export const SIDES: Record<SculptDetail, number> = { alto: 8, medio: 6, baixo: 5, longe: 4 };

interface Arrays {
  pos: ArrayLike<number>;
  nor: ArrayLike<number>;
  col: ArrayLike<number>;
  mask: ArrayLike<number>;
  glow: ArrayLike<number>;
  skinI: ArrayLike<number>;
  skinW: ArrayLike<number>;
  idx: ArrayLike<number>;
}

interface Entry {
  geo: THREE.BufferGeometry;
  users: number;
  tris: number;
}

/** Em ordem de uso: a mais antiga primeiro (usar de novo leva a entrada para o fim). */
const CACHE = new Map<string, Entry>();
const CACHE_SOFT_MAX = 48;
/**
 * Geometrias sem ninguém usando que ficam guardadas (o mesmo monstro volta logo: troca de detalhe, selvagem
 * da mesma espécie). Acima disso a mais antiga sem uso sai do cache e da placa, com a textura de morfos do GLB.
 */
export const GEOMETRIAS_DE_RESERVA = 16;

/** Descarta as geometrias sem uso mais antigas até caber no teto total e na reserva. */
function aparar(): void {
  let sobra = 0;
  for (const v of CACHE.values()) if (v.users <= 0) sobra++;
  for (const [k, v] of CACHE) {
    if (sobra <= GEOMETRIAS_DE_RESERVA && CACHE.size <= CACHE_SOFT_MAX) break;
    if (v.users > 0) continue;
    v.geo.dispose();
    CACHE.delete(k);
    sobra--;
  }
}

/** Quantas geometrias o cache guarda agora (em uso e na reserva), para os testes de vazamento. */
export function geometriasEmCache(): { total: number; emUso: number } {
  let emUso = 0;
  for (const v of CACHE.values()) if (v.users > 0) emUso++;
  return { total: CACHE.size, emUso };
}

/** Pega a entrada e a leva para o fim da ordem de uso. */
function pegar(key: string, e: Entry): Entry {
  CACHE.delete(key);
  CACHE.set(key, e);
  e.users++;
  return e;
}

/**
 * Outra fonte de geometria (os modelos GLB da fase 26). Quando ela tem o modelo da base pronto, a geometria vem
 * dela (mesmo formato e mesmo esqueleto); quando não tem, ou quando não consegue montar, o esculpido segue valendo.
 */
export interface GeometrySource {
  /** Prefixo da chave de cache quando esta fonte atende o genoma neste nível; null = usa o esculpido. */
  tag(g: Genome, d: SculptDetail): string | null;
  build(g: Genome, d: SculptDetail): { geo: THREE.BufferGeometry; tris: number } | null;
}
let source: GeometrySource | null = null;
/** Liga (ou desliga, com null) a fonte extra. A geometria já em cache continua valendo até sair do cache. */
export function setGeometrySource(s: GeometrySource | null): void {
  source = s;
}
/** `plain` ignora a fonte extra (a galeria mostra o esculpido ao lado do GLB). */
const keyOf = (g: Genome, d: SculptDetail, plain = false) => `${(!plain && source?.tag(g, d)) || ''}${d}|${JSON.stringify(g)}`;

/** Tenta a fonte extra; se ela falhar, guarda a recusa para não tentar de novo a cada quadro. */
function fromSource(key: string, g: Genome, d: SculptDetail, plain = false): Entry | null {
  if (plain || !source || !source.tag(g, d)) return null;
  let got: { geo: THREE.BufferGeometry; tris: number } | null = null;
  try {
    got = source.build(g, d);
  } catch (e) {
    console.warn('Modelo GLB falhou; usando a malha esculpida.', e);
  }
  if (!got) return null;
  const e: Entry = { geo: got.geo, users: 0, tris: got.tris };
  CACHE.set(key, e);
  return e;
}

function toGeo(a: Arrays): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(a.pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(a.nor), 3));
  g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(a.col), 3));
  g.setAttribute('aMask', new THREE.BufferAttribute(Float32Array.from(a.mask), 1));
  g.setAttribute('aGlow', new THREE.BufferAttribute(Float32Array.from(a.glow), 1));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(a.skinI), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from(a.skinW), 4));
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from(a.idx), 1));
  g.computeBoundingSphere();
  return g;
}

function buildSync(g: Genome, d: SculptDetail): Arrays {
  const spec = recipe(g);
  const data = sculpt(spec.prims, { res: SCULPT_RES[d], colors: spec.colors });
  const t = emptyMesh();
  for (const s of spec.tubes) tube({ ...s, sides: SIDES[d] || s.sides }, t);
  appendMesh(data, t);
  return data;
}

function store(key: string, a: Arrays): Entry {
  const e: Entry = { geo: toGeo(a), users: 0, tris: a.idx.length / 3 };
  CACHE.set(key, e);
  return e;
}

/** Geometry right now (cached or built on the spot). Call release() when done. */
export function acquireNow(g: Genome, d: SculptDetail, plain = false): { geo: THREE.BufferGeometry; tris: number } {
  const key = keyOf(g, d, plain);
  const e = pegar(key, CACHE.get(key) ?? fromSource(key, g, d, plain) ?? store(key, buildSync(g, d)));
  aparar();
  return e;
}

/** Geometry of a hand-made spec (villagers), cached under its own key. */
export function acquireSpecNow(key: string, spec: SculptSpec, d: SculptDetail): { geo: THREE.BufferGeometry; tris: number } {
  const k = `${d}|${key}`;
  let e = CACHE.get(k);
  if (!e) {
    const data = sculpt(spec.prims, { res: SCULPT_RES[d], colors: spec.colors });
    const t = emptyMesh();
    for (const s of spec.tubes) tube({ ...s, sides: SIDES[d] || s.sides }, t);
    appendMesh(data, t);
    e = store(k, data);
  }
  pegar(k, e);
  aparar();
  return e;
}

export function isCached(g: Genome, d: SculptDetail, plain = false): boolean {
  const key = keyOf(g, d, plain);
  return CACHE.has(key) || !!fromSource(key, g, d, plain);
}

export function release(geo: THREE.BufferGeometry): void {
  for (const e of CACHE.values()) if (e.geo === geo) e.users = Math.max(0, e.users - 1);
  aparar();
}

// ---------- background jobs ----------

type Done = () => void;
const waiting = new Map<string, Done[]>();
let worker: Worker | null = null;
let workerBroken = false;
let jobId = 0;
const jobKeys = new Map<number, { key: string; g: Genome; d: SculptDetail }>();
const fallbackQueue: Array<{ key: string; g: Genome; d: SculptDetail }> = [];
let fallbackScheduled = false;

function finish(key: string): void {
  const list = waiting.get(key) ?? [];
  waiting.delete(key);
  for (const cb of list) cb();
}

function runFallback(): void {
  fallbackScheduled = false;
  const job = fallbackQueue.shift();
  if (!job) return;
  if (!CACHE.has(job.key)) store(job.key, buildSync(job.g, job.d));
  finish(job.key);
  if (fallbackQueue.length) scheduleFallback();
}

function scheduleFallback(): void {
  if (fallbackScheduled) return;
  fallbackScheduled = true;
  setTimeout(runFallback, 16);
}

function breakWorker(): void {
  workerBroken = true;
  worker?.terminate();
  worker = null;
  // Anything the worker had in hand is redone here.
  for (const job of jobKeys.values()) fallbackQueue.push(job);
  jobKeys.clear();
  scheduleFallback();
}

function getWorker(): Worker | null {
  if (worker || workerBroken || typeof Worker === 'undefined') return worker;
  try {
    worker = new Worker(new URL('./sculptWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<Arrays & { id: number }>) => {
      const job = jobKeys.get(e.data.id);
      jobKeys.delete(e.data.id);
      if (!job) return;
      if (!CACHE.has(job.key)) store(job.key, e.data);
      finish(job.key);
    };
    worker.onerror = () => breakWorker();
  } catch {
    workerBroken = true;
    worker = null;
  }
  return worker;
}

/** Calls back once the geometry is cached (now if it already is). */
export function prepare(g: Genome, d: SculptDetail, done: Done, plain = false): void {
  const key = keyOf(g, d, plain);
  if (CACHE.has(key) || fromSource(key, g, d, plain)) return done();
  const list = waiting.get(key);
  if (list) return void list.push(done);
  waiting.set(key, [done]);
  const w = getWorker();
  if (w) {
    const id = ++jobId;
    jobKeys.set(id, { key, g, d });
    w.postMessage({ id, genome: g, res: SCULPT_RES[d], sides: SIDES[d] });
  } else {
    fallbackQueue.push({ key, g, d });
    scheduleFallback();
  }
}

/** For the debug state: how the meshing runs and how much is cached. */
export function serviceStats(): { worker: boolean; cached: number; pending: number } {
  return { worker: !!worker && !workerBroken, cached: CACHE.size, pending: waiting.size };
}

// ---------- detail per quality ----------

let detailPlayer: SculptDetail = 'alto';
let detailWild: SculptDetail = 'medio';

/** Set from the graphics preset: phones get lighter meshes. */
export function setSculptQuality(level: 'baixo' | 'medio' | 'alto'): void {
  detailPlayer = level === 'alto' ? 'alto' : level === 'medio' ? 'medio' : 'baixo';
  detailWild = level === 'alto' ? 'medio' : 'baixo';
}

export const detailFor = (role: 'player' | 'wild' | 'boss'): SculptDetail => (role === 'wild' ? detailWild : detailPlayer);
