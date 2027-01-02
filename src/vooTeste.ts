/**
 * Página de teste do voo (fase 30): o terreno de verdade do Planalto dos Ventos, com os pilares e as
 * correntes de ar, e um monstro Bípede com asas (rosto próprio do genoma) controlável pelo teclado e
 * pelo toque. A simulação anda em passos fixos de 1/60 s, então as medidas não dependem do FPS.
 * O smoke headless dirige a página por `window.__voo` (entrada, ir, config, estado, medidas).
 * Parâmetros: `?q=media|baixa|alta`, `?toque=1` (mostra os controles de toque), `?reduzir=1`.
 */
import './styles/main.css';
import { wrapAngle } from './core/math';
import { QUALITY_PRESETS } from './core/quality';
import type { Quality } from './core/settings';
import { BASES } from './data/body';
import type { Stats } from './data/elements';
import { CameraRig } from './entities/cameraRig';
import { CameraVoo } from './entities/cameraVoo';
import { PlayerBody, type MoveInput } from './entities/player';
import { TouchControls } from './input/touchControls';
import { ChunkStreamer } from './render/chunkStreamer';
import { Effects } from './render/effects';
import { GameRenderer } from './render/gameRenderer';
import { SculptCreature } from './render/sculpt/sculptCreature';
import { DecorField, PropField } from './render/scenery';
import { buildWaterMesh } from './render/terrainMesh';
import { CorrentesVisual, RastrosDeVoo } from './render/vooVisual';
import { designGenome } from './systems/body';
import { RAIO_BUSCA_CORRENTE, correnteEm } from './systems/correntes';
import { FLIGHT, capacidadeFolego, estaVoando, podeVoarAgora, poseDeVoo, type ContextoVoo, type EventoVoo } from './systems/flight';
import { walkSpeedFor } from './systems/monster';
import { atmosferaEm } from './world/atmosfera';
import { CHUNK_SIZE, chunkOf, loadRadiusFor } from './world/chunks';
import { chunkProps, generateProps, PropGrid, type Prop } from './world/props';
import { subidaEmPonto } from './world/vento';
import { DEFAULT_WORLD, WorldField } from './world/worldField';

const params = new URLSearchParams(location.search);
const quality = (params.get('q') as Quality) || 'media';
const preset = QUALITY_PRESETS[quality] ?? QUALITY_PRESETS.media;
const DT = 1 / 60;
const FOV_BASE = 60;
/** Centro do Planalto dos Ventos (fase 31, oeste). */
const PLANALTO = { x: -380, z: -100 };
/** Relógio do mundo fixo (meio da tarde: vento forte), para as medidas serem repetíveis. */
const RELOGIO = 15 * 60;

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const elEstado = document.querySelector<HTMLElement>('#estado')!;
const elBarra = document.querySelector<HTMLElement>('#barra')!;
const elEventos = document.querySelector<HTMLElement>('#eventos')!;
const elAviso = document.querySelector<HTMLElement>('#aviso')!;

const gfx = new GameRenderer(canvas, preset);
const world = new WorldField(DEFAULT_WORLD);
const legado = generateProps(world);
const grid = new PropGrid(legado);
const streamer = new ChunkStreamer(world, grid, { loadRadius: loadRadiusFor(preset.viewDistance), propDetail: preset.propDetail, view: preset.viewDistance });
const propField = new PropField(legado, preset.propDetail, preset.viewDistance);
const decor = new DecorField(world, preset.decorRadiusCells);
const efeitos = new Effects();
const correntesVisual = new CorrentesVisual();
const rastros = new RastrosDeVoo(0xeaf6ff);
gfx.scene.add(streamer.group, buildWaterMesh(world), propField.group, decor.group, efeitos.group, correntesVisual.points, rastros.group);

// ---------- Lugares de teste: o pilar mais perto do centro do planalto e a beira de um terraço ----------

/** Pilares de vento em volta de um ponto, direto da regra dos blocos (o streamer desta página não tem `keepOut`). */
function pilaresEmVolta(x: number, z: number, blocos: number): Prop[] {
  const c = chunkOf(x, z);
  const out: Prop[] = [];
  for (let dz = -blocos; dz <= blocos; dz++)
    for (let dx = -blocos; dx <= blocos; dx++) out.push(...chunkProps(world, c.cx + dx, c.cz + dz).filter((p) => p.kind === 'pilarVento'));
  return out;
}

/** Pilar com chão firme e quase plano em volta (10 m), o mais perto do centro. */
function acharPilar(): Prop {
  const lista = pilaresEmVolta(PLANALTO.x, PLANALTO.z, 3)
    .filter((p) => {
      const h = world.heightAt(p.x + 10, p.z);
      return h > world.waterLevel + 1 && Math.abs(h - p.y) < 2.5 && world.slopeAt(p.x + 10, p.z) < 0.6;
    })
    .sort((a, b) => Math.hypot(a.x - PLANALTO.x, a.z - PLANALTO.z) - Math.hypot(b.x - PLANALTO.x, b.z - PLANALTO.z));
  return lista[0] ?? { kind: 'pilarVento', x: PLANALTO.x, y: world.heightAt(PLANALTO.x, PLANALTO.z), z: PLANALTO.z, scale: 1, rotation: 0, radius: 0.9 };
}

/** Beira do terraço: o ponto do planalto com a maior queda em 12 m para o leste (+x). */
function acharTerraco(): { x: number; z: number; queda: number } {
  let melhor = { x: PLANALTO.x, z: PLANALTO.z, queda: 0 };
  for (let z = PLANALTO.z - 120; z <= PLANALTO.z + 120; z += 6) {
    for (let x = PLANALTO.x - 60; x <= PLANALTO.x + 160; x += 4) {
      const h = world.heightAt(x, z);
      const queda = h - world.heightAt(x + 12, z);
      if (queda > melhor.queda && h > world.waterLevel + 1 && world.slopeAt(x - 3, z) < 0.5) melhor = { x: x - 3, z, queda };
    }
  }
  return melhor;
}

const pilar = acharPilar();
let terraco: { x: number; z: number; queda: number } | null = null;

// ---------- Monstro ----------

const look = {
  body: 0x7fa8c9,
  belly: 0xeef4ff,
  accent: 0xf2c14e,
  core: 0x9ff0e2,
  horns: 'chifres' as const,
  ears: 'orelha' as const,
  earScale: 1.1,
  tailScale: 1.1,
  bodyScale: [1, 1, 1] as [number, number, number],
};
const corpo = new PlayerBody();
const modelo = new SculptCreature(undefined, { outline: true, role: 'player' });
modelo.root.name = 'monstro-voo';
gfx.scene.add(modelo.root);

const config = {
  asas: true,
  velocidade: 0,
  combate: false,
  reduzir: params.get('reduzir') === '1',
  contexto: { luta: false, fenda: false, ringue: false, caido: false } as Omit<ContextoVoo, 'naAgua'>,
};

function montarModelo(): void {
  modelo.setGenome(designGenome(look as Parameters<typeof designGenome>[0], 'bipede', 4, { costas: config.asas ? 'asas' : 'espinhos' }));
}
montarModelo();
corpo.applyBase(BASES.bipede.mods);

const rig = new CameraRig();
const camVoo = new CameraVoo();

function ir(x: number, z: number, facing = -Math.PI / 2): void {
  corpo.flightCapacity = capacidadeFolego(config.velocidade);
  corpo.placeAt(x, z, world, facing);
  rig.snapBehind(corpo.facing);
  streamer.update(x, z);
}

// ---------- Entrada (teclado, toque e a do smoke) ----------

const teclas = new Set<string>();
let puloNaFila = false;
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !e.repeat) puloNaFila = true;
  teclas.add(e.code);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
window.addEventListener('keyup', (e) => teclas.delete(e.code));
window.addEventListener('blur', () => teclas.clear());

const toque = new TouchControls();
document.body.appendChild(toque.root);
toque.setVisible(params.get('toque') === '1' || matchMedia('(pointer: coarse)').matches);

/** Entrada dirigida pelo smoke (soma com o teclado). */
const roteiro = { x: 0, y: 0, correr: false, segurar: false };

function lerEntrada(): MoveInput {
  const t = toque.read(1);
  const kx = (teclas.has('KeyD') ? 1 : 0) - (teclas.has('KeyA') ? 1 : 0);
  const ky = (teclas.has('KeyW') ? 1 : 0) - (teclas.has('KeyS') ? 1 : 0);
  rig.rotate(
    ((teclas.has('ArrowRight') ? 1 : 0) - (teclas.has('ArrowLeft') ? 1 : 0)) * 0.03 + t.lookX,
    ((teclas.has('ArrowDown') ? 1 : 0) - (teclas.has('ArrowUp') ? 1 : 0)) * 0.02 + t.lookY,
  );
  const usarToque = toque.active;
  const out: MoveInput = {
    x: roteiro.x || (usarToque ? t.moveX : kx),
    y: roteiro.y || (usarToque ? t.moveY : ky),
    sprint: roteiro.correr || teclas.has('ShiftLeft') || teclas.has('ShiftRight') || t.sprint,
    jump: puloNaFila || t.jump,
    fly: roteiro.segurar || teclas.has('Space') || t.fly,
  };
  // O pulo fica na fila até um passo de simulação rodar (um quadro pode não ter passo).
  puloNaFila = out.jump;
  return out;
}

// ---------- Medidas (em tempo de simulação) ----------

interface Medidas {
  simT: number;
  maxSubida: number;
  maxAltura: number;
  /** Maior altura em que o monstro ainda subia (vy > 0): o teto vale para a subida; o chão pode cair embaixo dele. */
  maxAlturaSubindo: number;
  maxHorizontalNoAr: number;
  tempoNoAr: number;
  decolouEm: number;
  zerouEm: number;
  pousouEm: number;
  /** Tempo de simulação em que o fôlego encheu no chão, depois do último pouso. */
  cheioEm: number;
  impactoVz: number;
  minFolegoNaCorrente: number;
  maxFolegoNaCorrente: number;
  eventos: Record<string, number>;
  quadros: number;
  segundos: number;
  fps: number;
  chamadasMax: number;
  gpu: string;
  pronto: boolean;
}

function medidasNovas(): Medidas {
  return {
    simT: 0,
    maxSubida: -Infinity,
    maxAltura: 0,
    maxAlturaSubindo: 0,
    maxHorizontalNoAr: 0,
    tempoNoAr: 0,
    decolouEm: -1,
    zerouEm: -1,
    pousouEm: -1,
    cheioEm: -1,
    impactoVz: 0,
    minFolegoNaCorrente: Infinity,
    maxFolegoNaCorrente: -Infinity,
    eventos: {},
    quadros: 0,
    segundos: 0,
    fps: 0,
    chamadasMax: 0,
    gpu: '',
    pronto: false,
  };
}
let medidas = medidasNovas();
const ultimosEventos: string[] = [];

// ---------- Simulação ----------

let relogio = RELOGIO;
let pilaresPerto: Prop[] = [];
let ventoLocal = 0;
let avisoAte = 0;

function podeAgora(): { pode: boolean; motivo: string | null } {
  return podeVoarAgora('bipede', config.asas ? 'asas' : 'espinhos', ['voo'], { ...config.contexto, naAgua: corpo.inWater });
}

function passo(entrada: MoveInput): void {
  const pode = podeAgora();
  corpo.flightAllowed = pode.pode;
  corpo.flightCapacity = capacidadeFolego(config.velocidade);
  const stats: Stats = { forca: 5, velocidade: config.velocidade, defesa: 5, mente: 5 };
  corpo.walkSpeed = walkSpeedFor(stats) * BASES.bipede.mods.speed;
  corpo.emCombate = config.combate;
  grid.perto(corpo.x, corpo.z, RAIO_BUSCA_CORRENTE, pilaresPerto);
  ventoLocal = atmosferaEm(world, corpo.x, corpo.z, relogio).vento;
  corpo.correnteSubida = correnteEm(pilaresPerto, corpo.x, corpo.z, corpo.altitude, ventoLocal);
  corpo.subidaVento = subidaEmPonto(world, world.config.seed, corpo.x, corpo.z, relogio);
  corpo.update(DT, entrada, rig.yaw, world, (x, z, r) => grid.resolve(x, z, r));
  relogio += DT;

  medidas.simT += DT;
  const voando = estaVoando(corpo.flight.estado);
  if (voando) {
    medidas.tempoNoAr += DT;
    medidas.maxSubida = Math.max(medidas.maxSubida, corpo.vy);
    medidas.maxHorizontalNoAr = Math.max(medidas.maxHorizontalNoAr, corpo.speed);
    if (corpo.flight.naCorrente) {
      medidas.minFolegoNaCorrente = Math.min(medidas.minFolegoNaCorrente, corpo.flight.folego);
      medidas.maxFolegoNaCorrente = Math.max(medidas.maxFolegoNaCorrente, corpo.flight.folego);
    }
  }
  medidas.maxAltura = Math.max(medidas.maxAltura, corpo.altitude);
  if (corpo.vy > 1e-3) medidas.maxAlturaSubindo = Math.max(medidas.maxAlturaSubindo, corpo.altitude);
  if (medidas.pousouEm >= 0 && medidas.cheioEm < 0 && corpo.grounded && corpo.flight.folego >= corpo.flightCapacity - 1e-6) medidas.cheioEm = medidas.simT;
  for (const e of corpo.vooEventos) tratarEvento(e, pode.motivo);
}

/** Eventos do voo: o que o jogo faria com o som, os efeitos e o aviso (aqui, anel de poeira e o registro). */
function tratarEvento(e: EventoVoo, motivo: string | null): void {
  medidas.eventos[e] = (medidas.eventos[e] ?? 0) + 1;
  if (e === 'decolou' && medidas.decolouEm < 0) medidas.decolouEm = medidas.simT;
  if (e === 'semFolego' && medidas.zerouEm < 0) medidas.zerouEm = medidas.simT;
  if (e === 'pousou') {
    medidas.pousouEm = medidas.simT;
    medidas.cheioEm = -1;
    medidas.impactoVz = corpo.impactoVz;
  }
  const chao = world.heightAt(corpo.x, corpo.z);
  if (e === 'decolou') efeitos.ring(corpo.x, chao, corpo.z, 2.4, 0xd8c49a, 0.5);
  if (e === 'pousou') efeitos.ring(corpo.x, chao, corpo.z, corpo.impactoVz > -2.5 ? 1.2 : 2.2, 0xd8c49a, 0.4);
  if (e === 'bloqueado' && motivo) {
    elAviso.textContent = motivo;
    elAviso.classList.add('visivel');
    avisoAte = performance.now() + 1800;
  }
  if (e !== 'batida') {
    ultimosEventos.unshift(NOMES_EVENTO[e]);
    ultimosEventos.length = Math.min(ultimosEventos.length, 4);
  }
}

const NOMES_EVENTO: Record<EventoVoo, string> = {
  decolou: 'Decolou',
  batida: 'Batida',
  planou: 'Planou',
  voltouASubir: 'Voltou a subir',
  semFolego: 'Sem fôlego',
  entrouNaCorrente: 'Entrou na corrente',
  saiuDaCorrente: 'Saiu da corrente',
  pousou: 'Pousou',
  bloqueado: 'Voo bloqueado',
};

// ---------- Laço ----------

let ultimo = performance.now();
let acumulado = 0;
let facingAntes = corpo.facing;
let giro = 0;
let tempoPilares = 0;
let inicioFps = performance.now();

function quadro(agora: number): void {
  const dt = Math.min(0.25, (agora - ultimo) / 1000);
  ultimo = agora;
  acumulado += dt;
  const entrada = lerEntrada();
  let passos = 0;
  while (acumulado >= DT && passos < 15) {
    passo(entrada);
    entrada.jump = false;
    puloNaFila = false;
    acumulado -= DT;
    passos++;
  }
  if (passos === 15) acumulado = 0;

  const voando = estaVoando(corpo.flight.estado);
  if (dt > 0) giro += (wrapAngle(corpo.facing - facingAntes) / dt - giro) * Math.min(1, dt * 10);
  facingAntes = corpo.facing;

  // Modelo: posição, rumo, inclinação leve na curva voando e pose das asas.
  modelo.root.position.set(corpo.x, corpo.y, corpo.z);
  modelo.root.rotation.y = corpo.facing;
  const inclinar = voando ? Math.max(-0.35, Math.min(0.35, -giro * 0.08)) : 0;
  modelo.root.rotation.z += (inclinar - modelo.root.rotation.z) * Math.min(1, dt * 6);
  modelo.animate(dt, {
    speedNorm: corpo.speed / corpo.walkSpeed,
    grounded: corpo.grounded,
    swimming: corpo.inWater,
    landed: corpo.landed,
    voo: poseDeVoo(corpo.flight.estado),
  });

  // Câmera de voo.
  const aj = camVoo.passo(dt, { voando, velocidade: corpo.speed, giro, reduzir: config.reduzir });
  rig.distanciaExtra = aj.distancia;
  rig.pitchExtra = aj.pitch;
  rig.taxaVertical = aj.taxaVertical;
  rig.update(dt, corpo.x, corpo.y, corpo.z, (x, z) => world.heightAt(x, z), world.waterLevel);
  const cam = gfx.camera;
  cam.position.set(rig.position.x, rig.position.y, rig.position.z);
  cam.lookAt(rig.target.x, rig.target.y, rig.target.z);
  if (Math.abs(cam.fov - (FOV_BASE + aj.fov)) > 0.01) {
    cam.fov = FOV_BASE + aj.fov;
    cam.updateProjectionMatrix();
  }
  if (aj.rolagem) cam.rotateZ(aj.rolagem);
  gfx.followFocus(corpo.x, corpo.y, corpo.z);

  // Mundo em volta, correntes e rastros.
  streamer.update(corpo.x, corpo.z);
  propField.update(corpo.x, corpo.z);
  decor.update(corpo.x, corpo.z);
  tempoPilares -= dt;
  if (tempoPilares <= 0) {
    tempoPilares = 0.5;
    correntesVisual.setPilares(grid.perto(corpo.x, corpo.z, 70), corpo.x, corpo.z);
  }
  correntesVisual.update(dt, config.reduzir, corpo.flight.naCorrente ? { x: corpo.x, z: corpo.z } : null);
  rastros.update(voando && corpo.speed > 6 && !config.reduzir, corpo.x, corpo.y + 1.1, corpo.z, corpo.facing, 1.3);
  efeitos.update(dt);
  const atm = atmosferaEm(world, corpo.x, corpo.z, relogio);
  gfx.setAtmosphere(world.biomeWeightsAt(corpo.x, corpo.z), Math.min(1, dt * 2));
  gfx.setRegiao(atm, Math.min(1, dt * 2));
  gfx.render();

  toque.setVoo({
    pode: corpo.flightAllowed,
    voando,
    folego: corpo.flight.folego / Math.max(0.1, corpo.flightCapacity),
    corrente: !!corpo.flight.naCorrente,
    noChao: corpo.grounded,
  });
  if (avisoAte && performance.now() > avisoAte) {
    elAviso.classList.remove('visivel');
    avisoAte = 0;
  }

  // FPS real (os 2 primeiros segundos carregam o mundo).
  if (agora - inicioFps > 2000) {
    medidas.quadros++;
    medidas.segundos += dt;
    medidas.fps = medidas.quadros / Math.max(0.001, medidas.segundos);
    medidas.chamadasMax = Math.max(medidas.chamadasMax, gfx.stats.calls);
  }
  medidas.pronto = true;
  mostrar(aj.fov);
  requestAnimationFrame(quadro);
}

const NOMES_ESTADO: Record<string, string> = {
  chao: 'no chão',
  salto: 'pulando',
  decolagem: 'decolando',
  voo: 'voando (subindo)',
  planando: 'planando',
  pousando: 'pousando',
};

let mostrarCada = 0;
function mostrar(fovExtra: number): void {
  if (mostrarCada++ % 6 !== 0) return;
  const f = (n: number, c = 1) => n.toFixed(c).replace('.', ',');
  const pode = podeAgora();
  elEstado.textContent = `Estado: ${NOMES_ESTADO[corpo.flight.estado]}${corpo.flight.naCorrente ? ' · na corrente' : ''}
Altura: ${f(corpo.altitude)} m (teto ${FLIGHT.teto} m) · subida ${f(corpo.vy)} m/s
Horizontal: ${f(corpo.speed)} m/s · vento ${f(ventoLocal)} m/s
Fôlego: ${f(corpo.flight.folego)} de ${f(corpo.flightCapacity)} s
Pode voar: ${pode.pode ? 'sim' : `não${pode.motivo ? ` (${pode.motivo})` : ''}`}
Câmera: +${f(rig.distanciaExtra)} m · campo +${f(fovExtra)}°
FPS: ${f(medidas.fps, 0)} · bloco ${CHUNK_SIZE} m`;
  const frac = corpo.flight.folego / Math.max(0.1, corpo.flightCapacity);
  (elBarra.firstElementChild as HTMLElement).style.width = `${Math.round(frac * 100)}%`;
  elBarra.setAttribute('aria-valuenow', String(Math.round(frac * 100)));
  elBarra.classList.toggle('corrente', !!corpo.flight.naCorrente);
  elEventos.textContent = ultimosEventos.join(' · ');
}

// ---------- Botões do painel ----------

function rotular(): void {
  const b = (a: string) => document.querySelector<HTMLButtonElement>(`[data-acao=${a}]`)!;
  b('asas').textContent = `Asas: ${config.asas ? 'sim' : 'não'}`;
  b('velocidade').textContent = `Velocidade: ${config.velocidade}`;
  b('combate').textContent = `Em combate: ${config.combate ? 'sim' : 'não'}`;
  b('reduzir').textContent = `Reduzir movimento: ${config.reduzir ? 'sim' : 'não'}`;
}

function irPilar(dist = 10): void {
  ir(pilar.x + dist, pilar.z, -Math.PI / 2);
}

function irTerraco(): void {
  terraco ??= acharTerraco();
  ir(terraco.x, terraco.z, Math.PI / 2);
  rig.snapBehind(Math.PI / 2);
}

document.querySelector('#painel')!.addEventListener('click', (e) => {
  const acao = (e.target as HTMLElement).closest('button')?.dataset.acao;
  if (!acao) return;
  (e.target as HTMLElement).blur();
  if (acao === 'pilar') irPilar();
  if (acao === 'terraco') irTerraco();
  if (acao === 'asas') {
    config.asas = !config.asas;
    montarModelo();
  }
  if (acao === 'velocidade') config.velocidade = config.velocidade >= 20 ? 0 : config.velocidade + 10;
  if (acao === 'combate') config.combate = !config.combate;
  if (acao === 'reduzir') config.reduzir = !config.reduzir;
  rotular();
});

// ---------- API do smoke ----------

const api = {
  estado: () => ({
    x: corpo.x,
    y: corpo.y,
    z: corpo.z,
    altitude: corpo.altitude,
    estado: corpo.flight.estado,
    folego: corpo.flight.folego,
    capacidade: corpo.flightCapacity,
    vy: corpo.vy,
    speed: corpo.speed,
    walkSpeed: corpo.walkSpeed,
    grounded: corpo.grounded,
    naCorrente: !!corpo.flight.naCorrente,
    corrente: corpo.correnteSubida,
    pode: podeAgora(),
    camera: { distanciaExtra: rig.distanciaExtra, fovExtra: camVoo.atual.fov, rolagem: camVoo.atual.rolagem, fov: gfx.camera.fov },
    toque: {
      rotulo: toque.root.querySelector('.tc-jump .tc-rotulo')?.textContent ?? '',
      anel: toque.root.querySelector('.tc-jump')?.classList.contains('tc-voo') ?? false,
    },
    modelo: { fonte: modelo.source, rosto: !!modelo.face },
  }),
  /** Entrada do roteiro: x, y (−1 a 1), correr, segurar (o pulo), pular (um toque). */
  entrada: (e: { x?: number; y?: number; correr?: boolean; segurar?: boolean; pular?: boolean }) => {
    if (e.x !== undefined) roteiro.x = e.x;
    if (e.y !== undefined) roteiro.y = e.y;
    if (e.correr !== undefined) roteiro.correr = e.correr;
    if (e.segurar !== undefined) roteiro.segurar = e.segurar;
    if (e.pular) puloNaFila = true;
  },
  ir: (x: number, z: number) => ir(x, z),
  irPilar,
  irTerraco: () => {
    irTerraco();
    return terraco;
  },
  pilar: () => ({ x: pilar.x, z: pilar.z, scale: pilar.scale }),
  config: (c: Partial<typeof config>) => {
    const asasAntes = config.asas;
    Object.assign(config, c);
    if (c.contexto) config.contexto = { ...{ luta: false, fenda: false, ringue: false, caido: false }, ...c.contexto };
    if (config.asas !== asasAntes) montarModelo();
    rotular();
  },
  medidas: () => ({ ...medidas, eventos: { ...medidas.eventos } }),
  /** Malhas de cenário desenhadas (nome e quantidade), para conferir que os pilares aparecem. */
  cenario: () => {
    const out: Record<string, number> = {};
    gfx.scene.traverse((o) => {
      const im = o as unknown as { isInstancedMesh?: boolean; count: number; name: string; visible: boolean };
      if (im.isInstancedMesh && im.visible) out[im.name] = (out[im.name] ?? 0) + im.count;
    });
    return out;
  },
  zerar: () => {
    const gpu = medidas.gpu;
    medidas = medidasNovas();
    medidas.gpu = gpu;
    medidas.pronto = true;
    inicioFps = performance.now() - 2001;
  },
};
(window as unknown as { __voo: typeof api }).__voo = api;

function nomeDaGpu(): string {
  const gl = gfx.renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
}

medidas.gpu = nomeDaGpu();
rotular();
irPilar();
window.addEventListener('resize', () => gfx.resize());
gfx.resize();
requestAnimationFrame((t) => {
  ultimo = t;
  inicioFps = t;
  quadro(t);
});
