/**
 * Biblioteca dos modelos GLB das 5 bases (fases 25 e 26): carrega cada arquivo uma vez (GLTFLoader + meshopt, sob
 * demanda), guarda as peças lidas e liga a fonte de geometria do sculptService.
 *
 * API para a integração no jogo (próxima onda):
 *
 *   import { ativarModelosGlb } from './render/glb/glbLibrary';
 *   await ativarModelosGlb();            // no boot, antes de criar os monstros (não trava: em erro, fica o esculpido)
 *   ativarModelosGlb({ carregar: false }) // só liga; cada base carrega quando aparece (o monstro usa o esculpido
 *                                          // até o GLB chegar e troca na próxima vez que montar a malha)
 *   desativarModelosGlb();               // volta para o esculpido (a opção "Modelos" do menu de gráficos, se houver)
 *
 * Se um GLB não carregar (arquivo ausente, rede, decodificador), a base fica marcada como "falhou" e o monstro usa a
 * malha esculpida: o jogo continua (critério da fase 25).
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { BASE_IDS, type BaseId, type Genome } from '../../data/body';
import { setGeometrySource, type SculptDetail } from '../sculpt/sculptService';
import { buildFromGlb, readGlb, type GlbSource } from './glbMesh';
import { GLB_FILE, type GlbLod } from './glbPlan';

export const MODELOS_URL = `${import.meta.env?.BASE_URL ?? '/'}modelos/`;

type Estado = { fase: 'carregando'; p: Promise<GlbSource | null> } | { fase: 'pronto'; src: GlbSource } | { fase: 'falhou'; erro: string };
const ESTADO = new Map<string, Estado>();
let loader: GLTFLoader | null = null;
let url = MODELOS_URL;

/**
 * Nível do GLB para cada nível de detalhe do esculpido. O 'longe' fica no esculpido (cerca de mil triângulos):
 * o GLB baixo tem 3,5 mil e passaria do orçamento de 1,8 mil dos monstros distantes.
 */
export const lodFor = (d: SculptDetail): GlbLod | null => (d === 'alto' ? 'alto' : d === 'longe' ? null : 'baixo');

function getLoader(): GLTFLoader {
  if (!loader) {
    loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  return loader;
}

/** Carrega (uma vez) o GLB de uma base e nível. Resolve null se falhar. */
export function carregarBase(base: BaseId, lod: GlbLod): Promise<GlbSource | null> {
  const k = GLB_FILE(base, lod);
  const e = ESTADO.get(k);
  if (e?.fase === 'pronto') return Promise.resolve(e.src);
  if (e?.fase === 'falhou') return Promise.resolve(null);
  if (e?.fase === 'carregando') return e.p;
  const p = (async () => {
    try {
      await MeshoptDecoder.ready;
      const gltf = await getLoader().loadAsync(url + k);
      const src = readGlb(gltf.scene);
      if (!src.pieces.size || !src.joints.length) throw new Error('GLB sem peças ou sem esqueleto');
      ESTADO.set(k, { fase: 'pronto', src });
      return src;
    } catch (err) {
      console.warn(`Modelo ${k} não carregou; usando a malha esculpida.`, err);
      ESTADO.set(k, { fase: 'falhou', erro: String(err) });
      return null;
    }
  })();
  ESTADO.set(k, { fase: 'carregando', p });
  return p;
}

/** Esquece o que foi carregado (testes; trocar de pasta de modelos). */
export function esquecerModelos(): void {
  ESTADO.clear();
}

/** Registra um GLB já lido (testes e ferramentas, sem rede). */
export function registrarBase(base: BaseId, lod: GlbLod, src: GlbSource | null): void {
  ESTADO.set(GLB_FILE(base, lod), src ? { fase: 'pronto', src } : { fase: 'falhou', erro: 'registrado como falho' });
}

const pronto = (base: BaseId, lod: GlbLod): GlbSource | null => {
  const e = ESTADO.get(GLB_FILE(base, lod));
  return e?.fase === 'pronto' ? e.src : null;
};

let ativo = false;
let sobDemanda = true;

/** A fonte de geometria que o sculptService consulta. */
const fonte = {
  tag(g: Genome, d: SculptDetail): string | null {
    const lod = lodFor(d);
    if (!lod) return null;
    if (pronto(g.base, lod)) return `glb:${lod}|`;
    if (sobDemanda && !ESTADO.has(GLB_FILE(g.base, lod))) void carregarBase(g.base, lod);
    return null;
  },
  build(g: Genome, d: SculptDetail): { geo: THREE.BufferGeometry; tris: number } | null {
    const lod = lodFor(d);
    const src = lod && pronto(g.base, lod);
    if (!src) return null;
    const got = buildFromGlb(src, g);
    return got ? { geo: got.geo, tris: got.tris } : null;
  },
};

/**
 * Liga os modelos GLB. Com `carregar` (padrão), espera os 10 arquivos (5 bases × 2 níveis); os que falharem ficam
 * no esculpido. `base` troca a pasta dos modelos (testes).
 */
export async function ativarModelosGlb(o: { carregar?: boolean; url?: string; niveis?: GlbLod[] } = {}): Promise<Record<string, boolean>> {
  if (o.url) url = o.url;
  ativo = true;
  sobDemanda = true;
  setGeometrySource(fonte);
  const out: Record<string, boolean> = {};
  if (o.carregar === false) return out;
  const niveis = o.niveis ?? ['alto', 'baixo'];
  await Promise.all(BASE_IDS.flatMap((b) => niveis.map(async (l) => (out[GLB_FILE(b, l)] = !!(await carregarBase(b, l))))));
  return out;
}

export function desativarModelosGlb(): void {
  ativo = false;
  setGeometrySource(null);
}

export const modelosGlbAtivos = () => ativo;

/** Estado de cada arquivo (para o painel de depuração e a galeria). */
export function estadoModelos(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, e] of ESTADO) out[k] = e.fase;
  return out;
}
