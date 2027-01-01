import { AudioEngine, type AudioDebug } from './audio/audioEngine';
import { BABBLE_PROFILES } from './audio/babble';
import { STINGER_KINDS, type StingerKind } from './audio/composer';
import { CREATURE_CALLS, type CreatureCall } from './audio/creatureVoice';
import { CATEGORIES, perfilDeSaidaPadrao, type Category, type OutputProfile, type VolumeSettings } from './audio/mixer';
import { MUSIC_LAYERS, MUSIC_THEME_IDS, type MusicLayer, type MusicThemeId } from './data/musicThemes';
import { NPCS } from './data/npcs';
import { EMITTER_KINDS, OVERLAY_IDS, SOUNDSCAPE_IDS, type EmitterKind, type OverlayId, type SoundscapeId } from './data/soundscapes';
import { SPECIES_IDS } from './data/species';
import { SURFACES, type Surface } from './data/footsteps';
import { WILD_IDS } from './data/wild';
import { BOSS_IDS } from './data/bosses';

/**
 * Sala de som (fase 29): página de teste que toca cada camada, paisagem, passo e voz, mostra o
 * estado do motor e mede a latência do evento até o som. Também expõe `window.__sons` para o
 * smoke de navegador (headless).
 */

const audio = new AudioEngine();
const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;
const painel = $('#painel');
let volumes: VolumeSettings = { master: 0.8, music: 0.5, sfx: 0.8, ambience: 0.8, voice: 0.8, ui: 0.8 };
let analyser: AnalyserNode | null = null;
let hora = 12;
let paisagem: SoundscapeId = 'verdejante';
const camadas: Record<OverlayId, number> = { agua: 0, fogo: 0, chuva: 0, vento: 0 };

function iniciar(): void {
  audio.unlock();
  audio.setVolumes(volumes);
  audio.setPerfilDeSaida(perfilDeSaidaPadrao({ coarsePointer: matchMedia('(pointer: coarse)').matches, width: innerWidth, userAgent: navigator.userAgent }));
  audio.startMusic();
  audio.mundo.atualizar({ bioma: paisagem, hora, perigo: 0 });
  const ctx = audio.context;
  if (ctx && !analyser) {
    analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    audio.outputNode?.connect(analyser);
  }
  painel.hidden = false;
  $('#iniciar').hidden = true;
}

/** Nível RMS na saída agora (o som está passando?). */
function nivel(): number {
  if (!analyser) return 0;
  const data = new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(data);
  let s = 0;
  for (const x of data) s += x * x;
  return Math.sqrt(s / data.length);
}

/** Espera o próximo "tique" rápido (MessageChannel não sofre o limite de 4 ms do setTimeout). */
const tick = (() => {
  const ch = new MessageChannel();
  const q: Array<() => void> = [];
  ch.port1.onmessage = () => q.shift()?.();
  return () => new Promise<void>((r) => (q.push(r), ch.port2.postMessage(0)));
})();

/**
 * Latência do evento até o som. `motor`: do evento (performance.now) até o sinal aparecer no
 * analisador dos efeitos, ou seja, o tempo que o jogo e o Web Audio levam para pôr o som no
 * grafo. `saida`: a latência do aparelho (buffer do sistema até o alto-falante) que o
 * AudioContext informa. O som toca em `motor + saida`.
 */
async function medirLatencia(vezes = 8): Promise<{ motor: number[]; saida: number; total: number[] }> {
  const ctx = audio.context;
  const efeitos = audio.categoryNode('efeitos');
  if (!ctx || !efeitos) return { motor: [], saida: 0, total: [] };
  const tap = ctx.createAnalyser();
  tap.fftSize = 128;
  efeitos.connect(tap);
  const data = new Float32Array(tap.fftSize);
  const loud = () => {
    tap.getFloatTimeDomainData(data);
    let m = 0;
    for (const x of data) m = Math.max(m, Math.abs(x));
    return m > 0.002;
  };
  const motor: number[] = [];
  const saida = ((ctx as AudioContext & { outputLatency?: number }).outputLatency || ctx.baseLatency || 0) * 1000;
  for (let i = 0; i < vezes; i++) {
    const quiet0 = performance.now();
    while (loud() && performance.now() - quiet0 < 2000) await tick();
    await new Promise((r) => setTimeout(r, 60));
    const t0 = performance.now();
    audio.hit(i % 2 === 0);
    while (!loud() && performance.now() - t0 < 1000) await tick();
    motor.push(performance.now() - t0);
  }
  efeitos.disconnect(tap);
  return { motor, saida, total: motor.map((m) => m + saida) };
}

/** Toca um efeito e devolve o pico que passou pela categoria de efeitos (o volume vale de verdade?). */
async function picoEfeito(): Promise<number> {
  const ctx = audio.context;
  const efeitos = audio.categoryNode('efeitos');
  if (!ctx || !efeitos) return -1;
  const tap = ctx.createAnalyser();
  tap.fftSize = 256;
  efeitos.connect(tap);
  const data = new Float32Array(tap.fftSize);
  audio.hit(false);
  let m = 0;
  const t0 = performance.now();
  while (performance.now() - t0 < 200) {
    tap.getFloatTimeDomainData(data);
    for (const x of data) m = Math.max(m, Math.abs(x));
    await tick();
  }
  efeitos.disconnect(tap);
  return m;
}

function tocarCamada(layer: MusicLayer | null, tema: MusicThemeId): void {
  const ganhos = Object.fromEntries(MUSIC_LAYERS.map((l) => [l, layer === null || l === layer ? 1 : 0])) as Record<MusicLayer, number>;
  audio.mundo.forcarMusica({ tema, chefe: tema === 'chefe' ? { raiz: 98, fase: 1 } : null, ganhos, marcadores: [], perigo: 0 });
}

function atualizarMundo(): void {
  audio.mundo.atualizar({ bioma: paisagem, lugar: paisagem === 'caverna' ? 'caverna' : paisagem === 'aldeia' ? 'aldeia' : 'aberto', hora, ...camadas });
}

const api = {
  iniciar,
  nivel,
  medirLatencia,
  picoEfeito,
  estado: (): AudioDebug => audio.depuracao(),
  camada: (layer: MusicLayer | null, tema: MusicThemeId = 'verdejante') => tocarCamada(layer, tema),
  diretor: () => audio.mundo.forcarMusica(null),
  perigo: (p: number) => audio.mundo.atualizar({ perigo: p }),
  paisagem: (id: SoundscapeId, h = hora, over: Partial<Record<OverlayId, number>> = {}) => {
    paisagem = id;
    hora = h;
    Object.assign(camadas, { agua: 0, fogo: 0, chuva: 0, vento: 0 }, over);
    atualizarMundo();
  },
  disparo: (tipo: EmitterKind) => audio.mundo.ambienceEngine?.fire({ tipo, ganho: [0.08, 0.12], espalhar: 0.5 }) ?? false,
  passo: (s: Surface, peso = 0.5, correndo = false) => audio.passo(s, { peso, correndo }),
  criatura: (id: string, call: CreatureCall) => audio.criatura(id, call),
  falar: (id: string, texto: string) => audio.voz.say(id, texto).duracao,
  marcador: (k: StingerKind) => audio.mundo.musicEngine?.stinger(k, Math.floor(Math.random() * 3)),
  volumes: (v: Partial<VolumeSettings>) => {
    volumes = { ...volumes, ...v };
    audio.setVolumes(volumes);
  },
  perfil: (p: OutputProfile) => audio.setPerfilDeSaida(p),
  efeito: () => audio.hit(false),
};
(window as unknown as { __sons: typeof api }).__sons = api;

// ---------- Interface ----------

function secao(titulo: string, texto = ''): HTMLElement {
  const h = document.createElement('h2');
  h.textContent = titulo;
  painel.append(h);
  if (texto) {
    const p = document.createElement('p');
    p.textContent = texto;
    painel.append(p);
  }
  const div = document.createElement('div');
  div.className = 'btns';
  painel.append(div);
  return div;
}

function botao(parent: HTMLElement, rotulo: string, fn: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = rotulo;
  b.onclick = fn;
  parent.append(b);
  return b;
}

function seletor(parent: HTMLElement, opcoes: readonly string[]): HTMLSelectElement {
  const s = document.createElement('select');
  for (const o of opcoes) s.append(new Option(o, o));
  parent.append(s);
  return s;
}

function montar(): void {
  const temaSel = seletor(
    secao(
      'Música: camadas',
      'Escolha o tema e toque uma camada sozinha, todas juntas, ou devolva ao diretor (que decide pelo perigo, pela hora e pelo lugar).',
    ),
    MUSIC_THEME_IDS,
  );
  const musica = temaSel.parentElement!;
  for (const l of MUSIC_LAYERS) botao(musica, l, () => tocarCamada(l, temaSel.value as MusicThemeId));
  botao(musica, 'todas', () => tocarCamada(null, temaSel.value as MusicThemeId));
  botao(musica, 'diretor', () => audio.mundo.forcarMusica(null));

  const perigo = secao('Perigo (diretor)');
  for (const p of [0, 0.35, 0.6, 1]) botao(perigo, `perigo ${p}`, () => (audio.mundo.forcarMusica(null), audio.mundo.atualizar({ perigo: p })));

  const marc = secao('Marcadores');
  for (const k of STINGER_KINDS) botao(marc, k, () => api.marcador(k));

  const amb = secao('Ambiente', 'Paisagem, hora do dia e camadas de proximidade.');
  for (const id of SOUNDSCAPE_IDS) botao(amb, id, () => api.paisagem(id, hora, camadas));
  const horas = secao('Hora');
  for (const h of [6, 12, 18.5, 23]) botao(horas, `${h}h`, () => ((hora = h), atualizarMundo()));
  const over = secao('Camadas (liga e desliga)');
  for (const id of OVERLAY_IDS) botao(over, id, () => ((camadas[id] = camadas[id] > 0 ? 0 : 0.8), atualizarMundo()));
  const disp = secao('Disparos');
  for (const k of EMITTER_KINDS) botao(disp, k, () => api.disparo(k));

  const passos = secao('Passos', 'Leve, médio e pesado; o último botão corre.');
  for (const s of SURFACES) {
    botao(passos, `${s} leve`, () => api.passo(s, 0));
    botao(passos, `${s} pesado`, () => api.passo(s, 1));
  }
  botao(passos, 'correr na neve', () => api.passo('neve', 0.5, true));

  const voz = secao('Voz das criaturas');
  const esp = seletor(voz, [...SPECIES_IDS, ...WILD_IDS, ...BOSS_IDS]);
  for (const c of CREATURE_CALLS) botao(voz, c, () => api.criatura(esp.value, c));

  const bal = secao('Balbucio dos moradores', 'Cada personagem tem timbre, tom, ritmo e sotaque próprios.');
  const npc = seletor(bal, Object.keys(NPCS));
  const texto = document.createElement('input');
  texto.type = 'text';
  texto.value = 'Olá, viajante! Tudo bem por aqui? Volte amanhã...';
  bal.append(texto);
  botao(bal, 'Falar', () => api.falar(npc.value, texto.value));
  botao(bal, 'Todos falam', () =>
    Object.keys(BABBLE_PROFILES).forEach((id, i) => setTimeout(() => api.falar(id, `Eu sou ${NPCS[id as keyof typeof NPCS]?.name ?? id}.`), i * 1600)),
  );

  const mix = secao('Mixagem');
  const grid = document.createElement('div');
  grid.className = 'grid';
  mix.append(grid);
  const keys: Array<[keyof VolumeSettings, string]> = [
    ['master', 'Mestre'],
    ['music', 'Música'],
    ['ambience', 'Ambiente'],
    ['sfx', 'Efeitos'],
    ['voice', 'Vozes'],
    ['ui', 'Interface'],
  ];
  for (const [k, rotulo] of keys) {
    const lab = document.createElement('label');
    const r = document.createElement('input');
    r.type = 'range';
    r.min = '0';
    r.max = '1';
    r.step = '0.05';
    r.value = String(volumes[k] ?? 0.8);
    r.oninput = () => api.volumes({ [k]: Number(r.value) });
    lab.append(rotulo, r);
    grid.append(lab);
  }
  const perfis = secao('Saída');
  for (const p of ['pc', 'celular'] as OutputProfile[]) botao(perfis, p, () => api.perfil(p));
  const lat = secao('Latência');
  const res = document.createElement('span');
  botao(lat, 'Medir latência', async () => {
    const r = await medirLatencia();
    const max = Math.max(...r.motor);
    const avg = r.motor.reduce((a, b) => a + b, 0) / r.motor.length;
    res.textContent = ` motor: máx ${max.toFixed(1)} ms, média ${avg.toFixed(1)} ms · aparelho: ${r.saida.toFixed(1)} ms · total máx ${(max + r.saida).toFixed(1)} ms`;
  });
  lat.append(res);

  const pre = document.createElement('pre');
  painel.append(pre);
  setInterval(() => {
    const d = audio.depuracao();
    const v = d.volumes ? CATEGORIES.map((c: Category) => `${c} ${d.volumes![c].toFixed(2)}`).join(' · ') : '';
    const cam = d.mundo.camadas ? MUSIC_LAYERS.map((l) => `${l} ${d.mundo.camadas![l].toFixed(2)}`).join(' · ') : '';
    pre.textContent = [
      `Contexto: ${d.estado} · perfil ${d.perfil} · nível ${nivel().toFixed(3)}`,
      `Tema ${d.mundo.temaTocando} · paisagem ${d.mundo.paisagem} · perigo ${d.mundo.perigo.toFixed(2)}`,
      `Camadas: ${cam}`,
      `Volumes: ${v}`,
      `Vozes ${d.vozes} · efeitos ${d.efeitos} · passos ${d.passos} · ducking ${d.ducking.join(', ') || 'nenhum'}`,
      `Leitos no cache: ${d.mundo.leitosEmCache.join(', ')}`,
      `Marcadores: ${d.mundo.marcadores.join(', ')}`,
    ].join('\n');
  }, 250);
}

$('#iniciar').onclick = () => {
  iniciar();
  if (!painel.childElementCount) montar();
};
