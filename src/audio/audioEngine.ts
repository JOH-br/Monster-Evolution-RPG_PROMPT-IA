import type { ElementId } from '../data/elements';
import { emitirSom } from './barramento';
import { superficieDe, type Surface, type SurfaceQuery } from '../data/footsteps';
import type { SpellKind } from '../data/spells';
import type { Ambience } from '../systems/music';
import { IR_SPEC, impulseResponse } from './beds';
import type { StingerKind } from './composer';
import type { CreatureCall } from './creatureVoice';
import { between, rng } from './dsp';
import { footstepNotes, type StepOpts } from './footstepSynth';
import {
  CATEGORIES,
  categoryVolumes,
  dbToGain,
  DUCK_ATTACK,
  DUCK_RELEASE,
  duckFactors,
  DuckState,
  masterVolume,
  OUTPUT_PRESETS,
  VOICE_LIMITS,
  VoicePool,
  type Category,
  type DuckReason,
  type OutputProfile,
  type VolumeSettings,
} from './mixer';
import { makeNoiseBuffer, NotePlayer, toAudioBuffer } from './notePlayer';
import { SampleBank } from './sampleBank';
import { ATTACK_SOUNDS, COMBATE2_SOUND, ELEMENT_SOUNDS, pickPitch, SOUND, soundForSkill, type Combate2Som, type SoundProfile } from './soundProfiles';
import { SoundWorld, type WorldSnapshot } from './soundWorld';
import type { SynthNote } from './synthNotes';
import { VoiceApi } from './voice';

/**
 * Áudio do jogo com Web Audio (fase 29). Som de evento é sintetizado na hora (variação a cada
 * toque); som contínuo (leitos de ambiente, reverberação da caverna) é amostra gerada pelo
 * próprio projeto. Cinco categorias com volume próprio, ducking, limites de vozes e uma cadeia
 * de saída (passa-altas, compressor, limitador) com predefinição para PC e celular.
 *
 * A API antiga continua igual (o jogo não precisou mudar). O que é novo:
 * - `mundo.atualizar({...})`: estado do jogo para a música em camadas e o ambiente;
 * - `passo(superfície, opções)`, `criatura(id, chamado)`, `voz.say(perfil, texto)`;
 * - `marcador(tipo)`, `abaixarMusica(s)`, `setPerfilDeSaida('celular' | 'pc')`, `depuracao()`.
 */

type Bus = 'sfx' | 'music' | 'ui';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private readonly cat = {} as Record<Category, GainNode>;
  private readonly duck = {} as Record<Category, GainNode>;
  private hp: BiquadFilterNode | null = null;
  private comp: DynamicsCompressorNode | null = null;
  private makeup: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private reverb: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private player: NotePlayer | null = null;
  private volumes: VolumeSettings = { master: 0.8, music: 0.5, sfx: 0.8 };
  private readonly duckState = new DuckState();
  private profile: OutputProfile = 'pc';
  private readonly pools = {
    efeitos: new VoicePool(VOICE_LIMITS.efeitos, 'descartar'),
    interface: new VoicePool(VOICE_LIMITS.interface, 'descartar'),
    passos: new VoicePool(VOICE_LIMITS.passos, 'roubar'),
  };
  private readonly stepHandles = new Map<number, () => void>();
  private stepFoot: 0 | 1 = 0;
  /** Quantas vezes cada perfil tocou (depuração e smokes). */
  private readonly tocados = new Map<string, number>();
  private readonly random = rng(29);
  /** Mundo sonoro: música em camadas e ambiente. Existe antes do unlock (guarda o estado). */
  readonly mundo = new SoundWorld();
  /** Vozes: balbucio dos personagens (`voz.say`) e chamados das criaturas. */
  readonly voz = new VoiceApi();
  samples: SampleBank | null = null;

  // Estado da API antiga (o jogo e os smokes leem por estes getters).
  private legacyKey = 'verdejante-dia';
  private combatWanted = false;
  private battleRoot: number | null = null;

  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      // "interactive": o navegador escolhe o menor buffer seguro (latência do evento até o som).
      const ctx = new Ctor({ latencyHint: 'interactive' });
      this.ctx = ctx;
      this.buildGraph(ctx);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  /** Monta o grafo: categorias -> ducking -> mestre -> passa-altas -> compressor -> ganho -> limitador. */
  private buildGraph(ctx: AudioContext): void {
    this.master = ctx.createGain();
    this.hp = ctx.createBiquadFilter();
    this.hp.type = 'highpass';
    this.comp = ctx.createDynamicsCompressor();
    this.makeup = ctx.createGain();
    this.limiter = ctx.createDynamicsCompressor();
    this.master.connect(this.hp).connect(this.comp).connect(this.makeup).connect(this.limiter).connect(ctx.destination);
    for (const c of CATEGORIES) {
      this.cat[c] = ctx.createGain();
      this.duck[c] = ctx.createGain();
      this.cat[c].connect(this.duck[c]).connect(this.master);
    }
    // Reverberação: ambiente, efeitos e vozes mandam um pouco; a caverna manda muito.
    this.reverb = ctx.createConvolver();
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.08;
    for (const c of ['ambiente', 'efeitos', 'vozes'] as Category[]) this.duck[c].connect(this.reverbSend);
    this.reverbSend.connect(this.reverb).connect(this.master);
    this.player = new NotePlayer(ctx, makeNoiseBuffer(ctx));
    this.applyProfile();
    this.setVolumes(this.volumes);
    this.mundo.attach({
      ctx,
      musica: this.cat.musica,
      ambiente: this.cat.ambiente,
      player: this.player,
      setReverb: (a) => this.reverbSend?.gain.setTargetAtTime(a, ctx.currentTime, 0.8),
    });
    this.voz.attach({ ctx, player: this.player, out: this.cat.vozes, duckForSpeech: (s) => this.duckFor('fala', s) });
    this.samples = new SampleBank(ctx);
    void this.samples.preload();
  }

  /** Aplica a predefinição de saída (PC ou celular) e a resposta de impulso correspondente. */
  private applyProfile(): void {
    const ctx = this.ctx;
    if (!ctx || !this.hp || !this.comp || !this.makeup || !this.limiter || !this.reverb) return;
    const p = OUTPUT_PRESETS[this.profile];
    this.hp.frequency.value = p.highpass;
    this.comp.threshold.value = p.compressor.threshold;
    this.comp.knee.value = p.compressor.knee;
    this.comp.ratio.value = p.compressor.ratio;
    this.comp.attack.value = p.compressor.attack;
    this.comp.release.value = p.compressor.release;
    this.makeup.gain.value = dbToGain(p.makeupDb);
    this.limiter.threshold.value = p.limiter.threshold;
    this.limiter.knee.value = 0;
    this.limiter.ratio.value = p.limiter.ratio;
    this.limiter.attack.value = p.limiter.attack;
    this.limiter.release.value = p.limiter.release;
    // O ConvolverNode exige a taxa do contexto.
    const spec = { ...IR_SPEC[p.irPerfil], rate: ctx.sampleRate };
    this.reverb.buffer = toAudioBuffer(ctx, impulseResponse(spec), spec.rate);
  }

  /** PC ou celular (compressor mais forte, passa-altas para alto-falante pequeno, eco mais curto). */
  setPerfilDeSaida(p: OutputProfile): void {
    if (p === this.profile) return;
    this.profile = p;
    this.applyProfile();
  }

  get perfilDeSaida(): OutputProfile {
    return this.profile;
  }

  /** Volumes das Configurações (os 3 da v3 e, se existirem, ambiente, vozes e interface). */
  setVolumes(v: VolumeSettings): void {
    this.volumes = { ...v };
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    const cv = categoryVolumes(v);
    rampTo(this.master.gain, masterVolume(v), t, 0.05);
    for (const c of CATEGORIES) rampTo(this.cat[c].gain, cv[c], t, 0.05);
  }

  /** Abaixa categorias por um motivo, por alguns segundos (volta devagar). */
  private duckFor(reason: DuckReason, seconds: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const before = duckFactors(this.duckState.active(now));
    this.duckState.add(reason, now, seconds);
    const f = duckFactors(this.duckState.active(now));
    const end = this.duckState.endsAt(now);
    for (const c of CATEGORIES) {
      const g = this.duck[c].gain;
      rampTo(g, f[c], now, DUCK_ATTACK, before[c]);
      if (f[c] < 1) {
        g.setValueAtTime(f[c], end);
        g.linearRampToValueAtTime(1, end + DUCK_RELEASE);
      }
    }
  }

  /** Golpe especial do chefe (ou qualquer momento que pede a música baixa). */
  abaixarMusica(seconds: number): void {
    this.duckFor('golpePesado', seconds);
  }

  // ---------- API antiga: música e clima (traduzida para o mundo sonoro) ----------

  /** Tema e paisagem do lugar. A chave vem de `ambienceFor` (`bioma-dia` ou `bioma-noite`). */
  setAmbience(a: Ambience): void {
    this.legacyKey = a.key;
    const [bioma, periodo] = a.key.split('-');
    this.mundo.legado({ bioma, hora: periodo === 'noite' ? 23 : 12 });
  }

  get ambienceKey(): string {
    return this.legacyKey;
  }

  /** Camada de combate: vira perigo 0,7 (tensão e combate entram). */
  setCombat(on: boolean): void {
    if (on === this.combatWanted) return;
    this.combatWanted = on;
    this.mundo.legado({ perigo: on ? 0.7 : 0 });
  }

  get combatOn(): boolean {
    return this.combatWanted;
  }

  startMusic(): void {
    this.mundo.startMusic();
  }

  stopMusic(): void {
    this.mundo.stopMusic();
    this.setBattle(null);
    this.setCombat(false);
  }

  /** Tema do chefe: nota raiz (Hz) e fase; null volta para a música do lugar. */
  setBattle(root: number | null, phase = 0): void {
    // A música de chefe começa: a legenda avisa (fase 39).
    if (root !== null && this.battleRoot === null) emitirSom({ tipo: 'chefe', fase: phase });
    this.battleRoot = root;
    this.mundo.definirChefe(root === null ? null : { raiz: root, fase: phase });
  }

  get inBattle(): boolean {
    return this.battleRoot !== null;
  }

  /** Marcador musical por evento: `vitoria`, `faseChefe`, `descoberta`. */
  marcador(kind: StingerKind): void {
    emitirSom({ tipo: 'marcador', kind });
    this.mundo.marcador(kind);
  }

  // ---------- Passos, criaturas e efeitos ----------

  /**
   * Passo numa superfície. Aceita a superfície pronta ou a consulta (`superficieDe`). Água funda
   * (nado) não toca. O pé alterna sozinho.
   */
  passo(surface: Surface | SurfaceQuery | null, opts: StepOpts = {}): boolean {
    const s = surface === null ? null : typeof surface === 'string' ? surface : superficieDe(surface);
    if (!s || !this.ctx) return false;
    this.stepFoot = this.stepFoot === 0 ? 1 : 0;
    const notes = footstepNotes(s, this.random, { pe: this.stepFoot, ...opts });
    const ok = this.playNotes(notes, 'passos', this.cat.efeitos);
    if (ok) this.contar(`passo:${s}`);
    return ok;
  }

  /** Chamado de criatura pela espécie (`ocioso`, `alerta`, `ataque`, `dor`, `desmaio`, `feliz`). */
  criatura(id: string, call: CreatureCall, opts: { volume?: number; pan?: number; distancia?: number; x?: number; z?: number } = {}): boolean {
    emitirSom({ tipo: 'criatura', id, call, pan: opts.pan, distancia: opts.distancia, x: opts.x, z: opts.z });
    const ok = this.voz.criatura(id, call, opts);
    if (ok) this.contar(`criatura:${call}`);
    return ok;
  }

  private contar(chave: string): void {
    this.tocados.set(chave, (this.tocados.get(chave) ?? 0) + 1);
  }

  private playNotes(notes: SynthNote[], group: 'efeitos' | 'interface' | 'passos', out: AudioNode, pitch = 1): boolean {
    const ctx = this.ctx;
    if (!ctx || !this.player || !out) return false;
    const now = ctx.currentTime;
    const len = notes.reduce((m, n) => Math.max(m, n.t + n.dur), 0);
    const slot = this.pools[group].start(now, now + len);
    if (slot.id === null) return false;
    if (slot.stolen !== null) this.stepHandles.get(slot.stolen)?.();
    const h = this.player.play(notes, out, now, pitch);
    if (group === 'passos') {
      const id = slot.id;
      this.stepHandles.set(id, () => h.stop());
      window.setTimeout(() => this.stepHandles.delete(id), len * 1000 + 100);
    }
    return true;
  }

  /** Perfil de 3 camadas (transitório, corpo, cauda) com uma das 3 variações de tom. */
  private playProfile(profile: SoundProfile, bus: Bus = 'sfx'): boolean {
    if (!this.ctx) return false;
    const notes: SynthNote[] = profile.layers.flatMap((l) => l.voices.map((v): SynthNote => ({ ...v, t: v.delay })));
    const group = bus === 'ui' ? 'interface' : 'efeitos';
    const out = bus === 'ui' ? this.cat.interface : bus === 'music' ? this.cat.musica : this.cat.efeitos;
    if (!this.playNotes(notes, group, out, pickPitch(this.random()))) return false;
    this.contar(profile.id);
    if (profile.duck) this.duckFor('golpePesado', profile.duck);
    return true;
  }

  click(): void {
    this.playProfile(SOUND.clique, 'ui');
  }

  jump(): void {
    this.tone(320, 0.18, 'sine', 0.22, 640);
  }

  /** Passo no chão (API antiga): grama, peso médio. Prefira `passo(superfície)`. */
  step(): void {
    this.passo('grama');
  }

  /** Bater de asas (o pulo de um monstro com asas). */
  flap(): void {
    this.playProfile(SOUND.asas);
  }

  /** Entrar na água: respingo forte. */
  splash(): void {
    this.passo('aguaRasa', { peso: 0.8, volume: 1.6 });
  }

  land(): void {
    this.burst(0.09, 380, 'lowpass', 0.45);
  }

  /** A hit landing on a wild monster. */
  hit(crit = false): void {
    this.playProfile(crit ? SOUND.critico : SOUND.acerto);
  }

  /** Som de um evento do Combate 2.0 (golpe, aparo, esquiva, aviso, reação). Devolve se tocou. */
  combate2(som: Combate2Som): boolean {
    emitirSom({ tipo: 'combate2', som });
    return this.playProfile(COMBATE2_SOUND[som]);
  }

  /** Timbre de um elemento sozinho (as duas metades de uma reação). */
  elemento(id: ElementId): void {
    this.playProfile(ELEMENT_SOUNDS[id]);
  }

  /** The player got bitten. */
  hurt(): void {
    this.tone(180, 0.22, 'sawtooth', 0.12, 70);
  }

  /** Golpe corpo a corpo (ataque básico e mineração). */
  swing(): void {
    this.playProfile(ATTACK_SOUNDS.golpe);
  }

  /** Cura (o tipo de ataque `cura`). */
  heal(): void {
    this.playProfile(ATTACK_SOUNDS.cura);
  }

  /** Magia com elemento: o timbre do elemento. Nome desconhecido cai em `terra`. */
  cast(element: string): void {
    this.playProfile(ELEMENT_SOUNDS[element as ElementId] ?? ELEMENT_SOUNDS.terra);
  }

  /** Qualquer habilidade (magia ou ramo do corpo): elemento se tiver, senão o tipo de ataque. */
  skill(spell: { element: ElementId | null; kind: SpellKind }): void {
    this.playProfile(soundForSkill(spell));
  }

  /** Início de uma evolução: arpejo que sobe com brilho. */
  evolve(): void {
    this.playProfile(SOUND.evolucao);
  }

  /** A wild monster is about to bite. */
  growl(): void {
    this.tone(110, 0.3, 'sawtooth', 0.06, 80);
  }

  defeat(): void {
    this.tone(520, 0.12, 'triangle', 0.14, 780);
    this.later(90, () => this.tone(780, 0.18, 'triangle', 0.12, 1040));
  }

  /** Not enough energy / still recharging. */
  denied(): void {
    this.tone(160, 0.12, 'square', 0.06, 140, 'ui');
  }

  private later(ms: number, fn: () => void): void {
    if (this.ctx) window.setTimeout(fn, ms);
  }

  /** A new level: a rising arpeggio. */
  levelUp(): void {
    [523, 659, 784, 1047].forEach((f, i) => this.later(i * 70, () => this.tone(f, 0.22, 'triangle', 0.13, f)));
  }

  /** An achievement: two notes for bronze, three for silver, four and a sparkle for gold. */
  achievement(tier: 'bronze' | 'prata' | 'ouro'): void {
    const notes = tier === 'ouro' ? [784, 988, 1175, 1568] : tier === 'prata' ? [659, 880, 1109] : [587, 880];
    notes.forEach((f, i) =>
      this.later(i * 90, () => {
        this.tone(f, 0.3, 'sine', 0.12, f);
        this.tone(f * 2, 0.18, 'triangle', 0.035, f * 2);
      }),
    );
    if (tier === 'ouro') this.later(380, () => this.burst(0.5, 6000, 'highpass', 0.12));
  }

  /** A quest handed in: a short fanfare ending on a chord. */
  fanfare(): void {
    [392, 523, 659].forEach((f, i) => this.later(i * 100, () => this.tone(f, 0.14, 'triangle', 0.12, f)));
    this.later(320, () => {
      for (const f of [523, 659, 784]) this.tone(f, 0.45, 'triangle', 0.07, f);
    });
  }

  /** A village under attack: a low horn. */
  horn(): void {
    this.tone(146, 0.9, 'sawtooth', 0.07, 138);
    this.tone(220, 0.9, 'triangle', 0.06, 207);
  }

  /** A building done: three hammer knocks and a bright end. */
  build(): void {
    for (let i = 0; i < 3; i++)
      this.later(i * 160, () => {
        this.burst(0.07, 900, 'bandpass', 0.5);
        this.tone(240, 0.06, 'square', 0.05, 180);
      });
    this.later(520, () => this.defeat());
  }

  /** Eating or drinking. */
  gulp(): void {
    this.tone(300, 0.08, 'sine', 0.14, 520);
    this.later(110, () => this.tone(340, 0.08, 'sine', 0.12, 600));
  }

  /** A menu or a conversation opens. */
  open(): void {
    this.tone(440, 0.09, 'sine', 0.07, 660, 'ui');
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, endFreq = freq, bus: Bus = 'sfx'): void {
    const ui = bus === 'ui';
    this.playNotes(
      [{ kind: 'tone', wave: type, freq, endFreq, t: 0, dur, gain, attack: 0.002 }],
      ui ? 'interface' : 'efeitos',
      ui ? this.cat.interface : this.cat.efeitos,
    );
  }

  private burst(dur: number, freq: number, type: BiquadFilterType, gain: number): void {
    const f = freq * between(this.random(), 0.9, 1.1);
    this.playNotes([{ kind: 'noise', filter: type, q: 1, freq: f, endFreq: f, t: 0, dur, gain, attack: 0.002 }], 'efeitos', this.cat.efeitos);
  }

  // ---------- Página de teste e depuração ----------

  get context(): AudioContext | null {
    return this.ctx;
  }

  /** Nó final antes da saída (a página de teste liga um analisador aqui para medir a latência). */
  get outputNode(): AudioNode | null {
    return this.limiter;
  }

  /** Nó de uma categoria (página de teste). */
  categoryNode(c: Category): GainNode | null {
    return this.ctx ? this.cat[c] : null;
  }

  depuracao(): AudioDebug {
    const ctx = this.ctx;
    const now = ctx?.currentTime ?? 0;
    return {
      perfil: this.profile,
      volumes: ctx ? (Object.fromEntries(CATEGORIES.map((c) => [c, targetOf(this.cat[c].gain)])) as Record<Category, number>) : null,
      mestre: this.master ? targetOf(this.master.gain) : null,
      ducking: this.duckState.active(now),
      mundo: this.mundo.snapshot(),
      vozes: this.voz.ativas(),
      efeitos: this.pools.efeitos.count(now),
      passos: this.pools.passos.count(now),
      tocados: Object.fromEntries(this.tocados),
      estado: ctx?.state ?? 'sem-contexto',
      latenciaBase: ctx ? (ctx.baseLatency ?? null) : null,
      latenciaSaida: ctx ? ((ctx as AudioContext & { outputLatency?: number }).outputLatency ?? null) : null,
    };
  }
}

/**
 * Rampa linear até `value` em `seconds`. Rampa linear (e não `setTargetAtTime`) porque o Chrome
 * não avança a automação exponencial de um nó parado (sem som passando): o volume ficaria velho
 * até o próximo som, e o primeiro som depois de zerar o controle ainda sairia alto.
 */
function rampTo(p: AudioParam, value: number, now: number, seconds: number, from = lastTarget.get(p) ?? p.value): void {
  // Parte do último alvo pedido (o `.value` de um nó parado também fica velho no Chrome).
  p.cancelScheduledValues(now);
  p.setValueAtTime(from, now);
  p.linearRampToValueAtTime(value, now + seconds);
  lastTarget.set(p, value);
}

/** Último alvo de cada parâmetro controlado por `rampTo`. */
const lastTarget = new WeakMap<AudioParam, number>();

/** Valor efetivo de um parâmetro: o último alvo pedido, ou o valor do nó. */
const targetOf = (p: AudioParam): number => lastTarget.get(p) ?? p.value;

export interface AudioDebug {
  perfil: OutputProfile;
  volumes: Record<Category, number> | null;
  mestre: number | null;
  ducking: DuckReason[];
  mundo: WorldSnapshot;
  vozes: number;
  efeitos: number;
  passos: number;
  /** Quantas vezes tocou cada som com nome (perfil, `passo:superfície`, `criatura:chamado`). */
  tocados: Record<string, number>;
  estado: AudioContextState | 'sem-contexto';
  latenciaBase: number | null;
  latenciaSaida: number | null;
}
