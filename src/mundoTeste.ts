/**
 * Página de teste do mapa em blocos (fase 31): voa pelo mundo de 1024 m e mede o streaming.
 * Mede por quadro: tempo total, custo do streaming (CPU), chamadas de desenho, malhas de terreno e
 * geometrias vivas; guarda a pior travada perto de cada troca de bloco. Serve ao smoke headless
 * (`window.__mundo`) e à conferência na placa de referência (abrir `mundo.html` no navegador).
 * Parâmetros: `?v=30` (m/s), `?q=media|baixa|alta`, `?espaco=masmorra:fornoAntigo|casa:vale-1|toca`.
 */
import * as THREE from 'three';
import { QUALITY_PRESETS } from './core/quality';
import type { Quality } from './core/settings';
import { MASMORRA_IDS, type MasmorraId } from './data/lugares31';
import { MASMORRAS } from './data/masmorras';
import { ChunkStreamer, TERRAIN_CACHE } from './render/chunkStreamer';
import { montarCasa, montarToca, MasmorraView } from './render/espacoRender';
import { GameRenderer } from './render/gameRenderer';
import { DecorField, PropField } from './render/scenery';
import { buildWaterMesh } from './render/terrainMesh';
import { BushField, VeinField } from './render/villageModels';
import { criarEstado, gradeDaMasmorra, resolverMasmorra, andar, usar, inicioDe, chegouAoFim } from './systems/masmorra';
import { criarMundo } from './systems/mundo';
import { colocarPeca, confortoDaToca, gradeDaToca } from './systems/toca';
import { abrirCasa } from './systems/entradas';
import { atmosferaEm } from './world/atmosfera';
import { generateBushes } from './world/bushes';
import { CHUNK_SIZE, chunkOf, loadRadiusFor } from './world/chunks';
import { generateProps, PropGrid } from './world/props';
import { generateVeins } from './world/veins';
import { DEFAULT_WORLD, WorldField } from './world/worldField';

const params = new URLSearchParams(location.search);
const quality = (params.get('q') as Quality) || 'media';
const preset = QUALITY_PRESETS[quality] ?? QUALITY_PRESETS.media;
const velocidade = Number(params.get('v') ?? 30);
const espaco = params.get('espaco');

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const hud = document.querySelector<HTMLElement>('#hud')!;
const gfx = new GameRenderer(canvas, preset);
const world = new WorldField(DEFAULT_WORLD);

/** Rota do voo: do centro ao pântano, ao norte, ao planalto, ao sul e de volta (m). */
const ROTA: Array<[number, number]> = [
  [0, 0],
  [200, -40],
  [420, -60],
  [430, -250],
  [200, -420],
  [-200, -420],
  [-420, -200],
  [-400, -40],
  [-420, 200],
  [-200, 420],
  [200, 420],
  [420, 200],
  [300, 60],
  [0, 0],
];
const comprimento = ROTA.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - ROTA[i][0], p[1] - ROTA[i][1]), 0);

function pontoNaRota(d: number): { x: number; z: number; dx: number; dz: number } {
  let resto = ((d % comprimento) + comprimento) % comprimento;
  for (let i = 1; i < ROTA.length; i++) {
    const [ax, az] = ROTA[i - 1];
    const [bx, bz] = ROTA[i];
    const l = Math.hypot(bx - ax, bz - az);
    if (resto <= l) {
      const t = resto / l;
      return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx: (bx - ax) / l, dz: (bz - az) / l };
    }
    resto -= l;
  }
  return { x: 0, z: 0, dx: 1, dz: 0 };
}

interface Medidas {
  quadros: number;
  segundos: number;
  piorQuadro: number;
  piorQuadroTroca: number;
  piorStreaming: number;
  trocas: number;
  chamadasMax: number;
  triangulosMax: number;
  terrenoMax: number;
  geometriasMax: number;
  blocosCarregados: number;
  /** Quadros acima de 50 ms perto de uma troca de bloco. */
  travadas: number;
  fps: number;
  gpu: string;
  pronto: boolean;
  distancia: number;
}

const medidas: Medidas = {
  quadros: 0,
  segundos: 0,
  piorQuadro: 0,
  piorQuadroTroca: 0,
  piorStreaming: 0,
  trocas: 0,
  chamadasMax: 0,
  triangulosMax: 0,
  terrenoMax: 0,
  geometriasMax: 0,
  blocosCarregados: 0,
  travadas: 0,
  fps: 0,
  gpu: '',
  pronto: false,
  distancia: 0,
};

function nomeDaGpu(): string {
  const gl = gfx.renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
}

// ---------- Cena do mundo aberto (o que o jogo tem de mundo, sem criaturas nem interface) ----------

let streamer: ChunkStreamer | null = null;
let propField: PropField | null = null;
let decor: DecorField | null = null;

function montarMundo(): void {
  const props = generateProps(world);
  const grid = new PropGrid(props);
  streamer = new ChunkStreamer(world, grid, { loadRadius: loadRadiusFor(preset.viewDistance), propDetail: preset.propDetail, view: preset.viewDistance });
  propField = new PropField(props, preset.propDetail, preset.viewDistance);
  decor = new DecorField(world, preset.decorRadiusCells);
  gfx.scene.add(
    streamer.group,
    buildWaterMesh(world),
    propField.group,
    decor.group,
    new BushField(generateBushes(world)).group,
    new VeinField(generateVeins(world)).group,
  );
}

// ---------- Espaços (masmorra, casa, Toca), para ver e fotografar ----------

let masmorra: {
  view: MasmorraView;
  passos: ReturnType<typeof resolverMasmorra>;
  estado: ReturnType<typeof criarEstado>;
  j: number;
  k: number;
  t: number;
} | null = null;

function montarEspaco(qual: string): void {
  gfx.scene.fog = null;
  // Fundo escuro: dentro de um espaço fechado não há céu.
  gfx.scene.background = new THREE.Color('#141a28');
  const [tipo, id] = qual.split(':');
  if (tipo === 'masmorra' && MASMORRA_IDS.includes(id as MasmorraId)) {
    const estado = criarEstado(MASMORRAS[id as MasmorraId]);
    const grade = gradeDaMasmorra(estado, () => null);
    const view = new MasmorraView(estado, grade);
    gfx.scene.add(view.group);
    masmorra = { view, passos: resolverMasmorra(MASMORRAS[id as MasmorraId]), estado, j: inicioDe(estado), k: 0, t: 0 };
    gfx.camera.position.set(0, Math.max(estado.W, estado.H) * 1.6, Math.max(estado.W, estado.H) * 1.3);
  } else if (tipo === 'casa') {
    const casa = abrirCasa(id ?? 'vale-0');
    if (casa) gfx.scene.add(montarCasa(casa.interior));
    hud.innerHTML = casa ? `<h1>Casa ${id}</h1>Interior com ${casa.interior.moveis.length} móveis` : '<h1>Casa não encontrada</h1>';
    gfx.camera.position.set(0, 7, 6);
  } else {
    const m = criarMundo();
    const ctx = { quantos: () => 99, gastar: () => {}, chefes: ['guardiaoVale', 'vazio'] as const, masmorras: ['observatorio'] as const, ovos: 1 };
    const pecas: Parameters<typeof colocarPeca>[1][] = [
      { peca: 'tapeteCouro', i: 1, j: 1, rot: 0 },
      { peca: 'fogareiro', i: 5, j: 3, rot: 0 },
      { peca: 'lanternaAmbar', i: 5, j: 0, rot: 0 },
      { peca: 'estanteRaiz', i: 0, j: 3, rot: 1 },
      { peca: 'trofeuVale', i: 8, j: 0, rot: 0 },
      { peca: 'trofeuVazio', i: 9, j: 0, rot: 0 },
      { peca: 'globoEstelar', i: 9, j: 4, rot: 0 },
      { peca: 'mesaPedra', i: 7, j: 6, rot: 0 },
      { peca: 'banquinho', i: 7, j: 7, rot: 0 },
      { peca: 'vasoErvas', i: 10, j: 8, rot: 0 },
      { peca: 'tapeteFibra', i: 4, j: 5, rot: 0 },
      { peca: 'ninhoVazio', i: 1, j: 7, rot: 0 },
    ];
    for (const p of pecas) colocarPeca(m.toca, p, { ...ctx, chefes: [...ctx.chefes], masmorras: [...ctx.masmorras] });
    gfx.scene.add(montarToca(m.toca, gradeDaToca(m.toca)));
    hud.innerHTML = `<h1>Toca do monstro</h1>${m.toca.pecas.length} peças · conforto ${confortoDaToca(m.toca)}`;
    gfx.camera.position.set(0, 11, 9);
  }
  gfx.camera.lookAt(0, 0, 0);
}

// ---------- Laço ----------

let distancia = 0;
let ultimo = performance.now();
let blocoAntes = '';
let quadrosDesdeTroca = 99;
let rodando = true;
let inicioMedida = performance.now();
const alvo = new THREE.Vector3();

function quadro(agora: number): void {
  const dt = Math.min(0.25, (agora - ultimo) / 1000);
  const frameMs = agora - ultimo;
  ultimo = agora;
  if (espaco) {
    if (masmorra && masmorra.passos) {
      // Reproduz a solução do resolvedor, um passo a cada 0,25 s.
      masmorra.t += dt;
      while (masmorra.t > 0.25 && masmorra.k < masmorra.passos.passos.length) {
        masmorra.t -= 0.25;
        const p = masmorra.passos.passos[masmorra.k++];
        if (p.tipo === 'andar') masmorra.j = andar(masmorra.estado, masmorra.j, p.dir);
        else usar(masmorra.estado, masmorra.j, p.alvo);
      }
      masmorra.view.sync(masmorra.j, dt);
      if (masmorra.k % 4 === 0 || masmorra.k === masmorra.passos.passos.length) {
        const fim = chegouAoFim(masmorra.estado, masmorra.j) ? ' · saída alcançada' : '';
        hud.innerHTML = `<h1>${masmorra.estado.def.nome}</h1>Solução do resolvedor: passo ${masmorra.k} de ${masmorra.passos.passos.length}${fim}`;
      }
    }
    gfx.render();
    medidas.chamadasMax = Math.max(medidas.chamadasMax, gfx.stats.calls);
    medidas.pronto = true;
    requestAnimationFrame(quadro);
    return;
  }
  if (rodando) distancia += velocidade * dt;
  const p = pontoNaRota(distancia);
  const chao = Math.max(world.heightAt(p.x, p.z), world.waterLevel);
  gfx.camera.position.set(p.x - p.dx * 14, chao + 16, p.z - p.dz * 14);
  alvo.set(p.x + p.dx * 30, chao + 2, p.z + p.dz * 30);
  gfx.camera.lookAt(alvo);
  gfx.followFocus(p.x, chao, p.z);

  const t0 = performance.now();
  streamer!.update(p.x, p.z);
  propField!.update(p.x, p.z);
  decor!.update(p.x, p.z);
  const custo = performance.now() - t0;

  const atm = atmosferaEm(world, p.x, p.z, 300);
  gfx.setAtmosphere(world.biomeWeightsAt(p.x, p.z), Math.min(1, dt * 2));
  gfx.setRegiao(atm, Math.min(1, dt * 2));
  gfx.render();

  const c = chunkOf(p.x, p.z);
  const bloco = `${c.cx},${c.cz}`;
  if (bloco !== blocoAntes) {
    if (blocoAntes) medidas.trocas++;
    blocoAntes = bloco;
    quadrosDesdeTroca = 0;
  } else quadrosDesdeTroca++;

  // Os primeiros 2 s carregam o mundo em volta: não contam como travada.
  if (agora - inicioMedida > 2000) {
    medidas.quadros++;
    medidas.segundos += dt;
    medidas.piorQuadro = Math.max(medidas.piorQuadro, frameMs);
    medidas.piorStreaming = Math.max(medidas.piorStreaming, custo);
    if (quadrosDesdeTroca <= 3) {
      medidas.piorQuadroTroca = Math.max(medidas.piorQuadroTroca, frameMs);
      if (frameMs > 50) medidas.travadas++;
    }
    const st = gfx.stats;
    medidas.chamadasMax = Math.max(medidas.chamadasMax, st.calls);
    medidas.triangulosMax = Math.max(medidas.triangulosMax, st.triangles);
    medidas.terrenoMax = Math.max(medidas.terrenoMax, streamer!.meshCount);
    medidas.geometriasMax = Math.max(medidas.geometriasMax, gfx.renderer.info.memory.geometries);
    medidas.fps = medidas.quadros / Math.max(0.001, medidas.segundos);
  }
  medidas.blocosCarregados = streamer!.meshCount;
  medidas.distancia = distancia;
  medidas.pronto = true;
  if (medidas.quadros % 10 === 0) mostrar(p.x, p.z);
  requestAnimationFrame(quadro);
}

function mostrar(x: number, z: number): void {
  const f = (n: number) => n.toFixed(1).replace('.', ',');
  hud.innerHTML = `<h1>Mapa em blocos: voo de teste</h1>Qualidade: ${quality} · ${velocidade} m/s
Posição: ${Math.round(x)}, ${Math.round(z)} (${world.biomaAt(x, z)})
Blocos com terreno: ${medidas.blocosCarregados} (cache até ${TERRAIN_CACHE})
Trocas de bloco: ${medidas.trocas}
FPS médio: ${f(medidas.fps)}
Pior quadro: ${f(medidas.piorQuadro)} ms · perto de troca: ${f(medidas.piorQuadroTroca)} ms
Pior custo do streaming: ${f(medidas.piorStreaming)} ms
Chamadas de desenho (máx.): ${medidas.chamadasMax}
Malhas de terreno (máx.): ${medidas.terrenoMax} · geometrias: ${medidas.geometriasMax}
Bloco: ${CHUNK_SIZE} m · GPU: ${medidas.gpu}`;
}

const api = {
  medidas: () => ({ ...medidas }),
  /** Zera as medidas (depois de carregar o começo). */
  zerar: () => {
    Object.assign(medidas, {
      quadros: 0,
      segundos: 0,
      piorQuadro: 0,
      piorQuadroTroca: 0,
      piorStreaming: 0,
      trocas: 0,
      chamadasMax: 0,
      triangulosMax: 0,
      terrenoMax: 0,
      geometriasMax: 0,
      travadas: 0,
      fps: 0,
    });
    inicioMedida = performance.now() - 2001;
  },
  pausar: (p: boolean) => {
    rodando = !p;
  },
  irPara: (d: number) => {
    distancia = d;
  },
  comprimento,
  masmorraPasso: () =>
    masmorra
      ? {
          k: masmorra.k,
          total: masmorra.passos?.passos.length ?? 0,
          fim: masmorra.estado.pecas.fim,
          j: masmorra.j,
          chegou: chegouAoFim(masmorra.estado, masmorra.j),
        }
      : null,
};
(window as unknown as { __mundo: typeof api }).__mundo = api;

medidas.gpu = nomeDaGpu();
if (espaco) montarEspaco(espaco);
else montarMundo();
window.addEventListener('resize', () => gfx.resize());
requestAnimationFrame((t) => {
  ultimo = t;
  inicioMedida = t;
  quadro(t);
});
