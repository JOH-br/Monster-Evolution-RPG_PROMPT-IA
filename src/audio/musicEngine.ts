import { MUSIC_LAYERS, type MusicLayer, type MusicThemeId } from '../data/musicThemes';
import { notesForStep, runtimeFor, stepSeconds, STEPS_PER_BAR, stingerNotes, type StingerKind, type ThemeRuntime } from './composer';
import { LAYER_FADE_IN, LAYER_FADE_OUT, type MusicOutput } from './musicDirector';
import { DUCK_RULES } from './mixer';
import type { NotePlayer } from './notePlayer';

/**
 * Motor da música em camadas (fase 29). Agendador com olhar adiante: um temporizador acorda a
 * cada 25 ms e agenda no relógio do AudioContext as notas dos próximos 120 ms (técnica "dois
 * relógios"). Todas as camadas tocam no mesmo passo; cada uma tem um ganho que entra e sai.
 * A troca de tema espera a fronteira do compasso; marcadores entram no próximo tempo.
 */

export const LOOKAHEAD = 0.12;
export const TICK_MS = 25;
/** Camada abaixo disto não agenda notas (economia). */
const SILENT = 0.002;

export class MusicEngine {
  private readonly layerGain = {} as Record<MusicLayer, GainNode>;
  private readonly target = {} as Record<MusicLayer, number>;
  private readonly sum: GainNode;
  private readonly stingerBus: GainNode;
  private rt: ThemeRuntime;
  private themeId: MusicThemeId = 'verdejante';
  private pendingTheme: { id: MusicThemeId; boss: { raiz: number; fase: number } | null } | null = null;
  private step = 0;
  private nextTime = 0;
  private timer: number | null = null;
  private readonly seed: number;
  private pendingStingers: Array<{ kind: StingerKind; variant: number }> = [];
  /** Contagem de notas agendadas por camada (para a página de teste e a depuração). */
  readonly scheduled: Record<MusicLayer, number> = Object.fromEntries(MUSIC_LAYERS.map((l) => [l, 0])) as Record<MusicLayer, number>;

  constructor(
    private readonly ctx: AudioContext,
    out: AudioNode,
    private readonly player: NotePlayer,
    seed = 1,
  ) {
    this.seed = seed;
    this.sum = ctx.createGain();
    this.sum.connect(out);
    this.stingerBus = ctx.createGain();
    this.stingerBus.connect(out);
    for (const l of MUSIC_LAYERS) {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(this.sum);
      this.layerGain[l] = g;
      this.target[l] = 0;
    }
    this.rt = runtimeFor('verdejante');
  }

  get running(): boolean {
    return this.timer !== null;
  }

  get theme(): MusicThemeId {
    return this.themeId;
  }

  get bpm(): number {
    return this.rt.bpm;
  }

  /** Ganho atual de cada camada (valor do nó). */
  layerLevels(): Record<MusicLayer, number> {
    return Object.fromEntries(MUSIC_LAYERS.map((l) => [l, this.layerGain[l].gain.value])) as Record<MusicLayer, number>;
  }

  layerTargets(): Record<MusicLayer, number> {
    return { ...this.target };
  }

  start(): void {
    if (this.timer !== null) return;
    this.nextTime = this.ctx.currentTime + 0.06;
    this.timer = window.setInterval(() => this.tick(), TICK_MS);
    this.tick();
  }

  stop(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    const t = this.ctx.currentTime;
    for (const l of MUSIC_LAYERS) {
      this.layerGain[l].gain.cancelScheduledValues(t);
      this.layerGain[l].gain.setTargetAtTime(0, t, 0.3);
      this.target[l] = 0;
    }
  }

  /** Aplica a saída do diretor: ganhos das camadas, tema e marcadores. */
  apply(o: MusicOutput, variant: () => number): void {
    const t = this.ctx.currentTime;
    for (const l of MUSIC_LAYERS) {
      const want = o.ganhos[l];
      if (Math.abs(want - this.target[l]) < 0.01) continue;
      const rising = want > this.target[l];
      this.target[l] = want;
      const g = this.layerGain[l].gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.setTargetAtTime(want, t, (rising ? LAYER_FADE_IN : LAYER_FADE_OUT) / 3);
    }
    const bossChanged =
      o.tema === 'chefe' && o.chefe && (this.rt.bpm !== runtimeFor('chefe', o.chefe).bpm || this.rt.tonica !== runtimeFor('chefe', o.chefe).tonica);
    if (o.tema !== this.themeId || bossChanged) this.pendingTheme = { id: o.tema, boss: o.chefe };
    else this.pendingTheme = null;
    for (const k of o.marcadores) this.pendingStingers.push({ kind: k, variant: variant() });
    // Sem o agendador rodando (antes do começo), aplica o tema na hora.
    if (this.timer === null && this.pendingTheme) this.switchTheme();
  }

  /** Marcador fora do diretor (página de teste). */
  stinger(kind: StingerKind, variant = 0): void {
    this.pendingStingers.push({ kind, variant });
    if (this.timer === null) this.playStingers(this.ctx.currentTime + 0.02);
  }

  private switchTheme(): void {
    if (!this.pendingTheme) return;
    this.themeId = this.pendingTheme.id;
    this.rt = runtimeFor(this.pendingTheme.id, this.pendingTheme.boss);
    this.pendingTheme = null;
  }

  private tick(): void {
    const ctx = this.ctx;
    // Aba em segundo plano: se o relógio passou muito do agendado, pula para agora (não acumula).
    if (this.nextTime < ctx.currentTime - 0.25) this.nextTime = ctx.currentTime + 0.05;
    while (this.nextTime < ctx.currentTime + LOOKAHEAD) {
      const s = this.step % STEPS_PER_BAR;
      if (s === 0 && this.pendingTheme) {
        this.switchTheme();
        // Começa o tema novo do compasso 0 (o pad entra na hora).
        this.step = 0;
      }
      if (this.pendingStingers.length && this.step % 4 === 0) this.playStingers(this.nextTime);
      for (const l of MUSIC_LAYERS) {
        if (this.target[l] < SILENT && this.layerGain[l].gain.value < SILENT) continue;
        const notes = notesForStep(this.rt, l, this.step, this.seed);
        if (!notes.length) continue;
        this.player.play(notes, this.layerGain[l], this.nextTime);
        this.scheduled[l] += notes.length;
      }
      this.nextTime += stepSeconds(this.rt.bpm);
      this.step++;
    }
  }

  private playStingers(at: number): void {
    const list = this.pendingStingers;
    this.pendingStingers = [];
    for (const { kind, variant } of list.slice(0, 2)) {
      const notes = stingerNotes(this.rt, kind, variant);
      const h = this.player.play(notes, this.stingerBus, at);
      // Ducking do marcador: as camadas abaixam enquanto ele toca.
      const f = DUCK_RULES.marcador.musica ?? 1;
      const g = this.sum.gain;
      g.cancelScheduledValues(at);
      g.setTargetAtTime(f, at, 0.03);
      g.setTargetAtTime(1, h.end, 0.4);
    }
  }
}
