import { OVERLAY_IDS, OVERLAYS, SOUNDSCAPES, type Emitter, type OverlayId, type Periodo, type SoundscapeId } from '../data/soundscapes';
import { BedRenderer } from './bedRenderer';
import { BED_CACHE, BED_RATE, LruCache } from './beds';
import { between, rng } from './dsp';
import { emitterNotes, emitterRate, nextEmitterDelay } from './emitters';
import { VOICE_LIMITS, VoicePool } from './mixer';
import { toAudioBuffer, type NotePlayer } from './notePlayer';

/**
 * Motor de ambiente (fase 29): o leito em laço da paisagem (com troca cruzada de 3 s), as
 * camadas por proximidade (água, fogo, chuva, vento), as rajadas em tempo real sobre o leito
 * e os disparos aleatórios por período do dia. Os leitos são renderizados pelo próprio projeto
 * (`beds.ts`) num Worker na primeira vez que são pedidos e ficam num cache pequeno; enquanto o
 * leito novo não fica pronto, o anterior continua tocando (a troca de bioma nunca trava o quadro).
 */

export interface AmbienceState {
  paisagem: SoundscapeId;
  periodo: Periodo;
  /** Volume de cada camada de proximidade (0 a 1). */
  camadas: Partial<Record<OverlayId, number>>;
}

/** Troca cruzada entre paisagens (s). */
export const BED_CROSSFADE = 3;
const TICK_MS = 250;

interface BedVoice {
  key: string;
  gain: GainNode;
  sources: AudioBufferSourceNode[];
}

export class AmbienceEngine {
  private readonly bedCache = new LruCache<string, AudioBuffer>(BED_CACHE);
  private readonly out: GainNode;
  private bed: BedVoice | null = null;
  private readonly overlays = new Map<OverlayId, BedVoice>();
  private state: AmbienceState | null = null;
  private timer: number | null = null;
  private readonly nextAt = new Map<string, number>();
  private readonly random = rng(20270101);
  private readonly pool = new VoicePool(VOICE_LIMITS.ambiente, 'descartar');
  private nextGust = 0;
  private bedSince = 0;
  private readonly renderer = new BedRenderer();
  private readonly requested = new Set<string>();
  private wantBed: string | null = null;
  private readonly wantOverlay = new Map<OverlayId, number>();
  /** Disparos tocados por tipo (página de teste e depuração). */
  readonly fired: Record<string, number> = {};

  constructor(
    private readonly ctx: AudioContext,
    out: AudioNode,
    private readonly player: NotePlayer,
  ) {
    this.out = ctx.createGain();
    this.out.connect(out);
  }

  get current(): SoundscapeId | null {
    return this.state?.paisagem ?? null;
  }

  cachedBeds(): string[] {
    return this.bedCache.keys();
  }

  start(): void {
    if (this.timer !== null) return;
    this.timer = window.setInterval(() => this.tick(), TICK_MS);
  }

  stop(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
  }

  set(s: AmbienceState): void {
    const prev = this.state;
    this.state = s;
    if (!prev || prev.paisagem !== s.paisagem) this.switchBed(s.paisagem);
    for (const id of OVERLAY_IDS) this.setOverlay(id, s.camadas[id] ?? 0);
    if (!prev || prev.periodo !== s.periodo || prev.paisagem !== s.paisagem) this.nextAt.clear();
  }

  /** Tempos de renderização dos leitos (ms) e se o Worker está em uso (depuração). */
  renderInfo(): { worker: boolean; tempos: Record<string, number> } {
    return { worker: this.renderer.usaWorker, tempos: { ...this.renderer.tempos } };
  }

  /** Buffer do leito se já estiver pronto; senão pede a renderização e devolve null. */
  private bedBuffer(key: string): AudioBuffer | null {
    const hit = this.bedCache.get(key);
    if (hit) return hit;
    if (!this.requested.has(key)) {
      this.requested.add(key);
      void this.renderer.render(key).then((data) => {
        this.requested.delete(key);
        this.bedCache.set(key, toAudioBuffer(this.ctx, [data], BED_RATE));
        this.refresh();
      });
    }
    return null;
  }

  /** Um leito ficou pronto: aplica o que está pendente. */
  private refresh(): void {
    this.applyBed();
    for (const [id, level] of this.wantOverlay) this.setOverlay(id, level);
  }

  /** Duas fontes do mesmo leito, defasadas meio laço e abertas em L e R: estéreo sem custo de memória. */
  private startBed(key: string, buf: AudioBuffer, level: number, fade: number): BedVoice {
    const ctx = this.ctx;
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + fade);
    gain.connect(this.out);
    const sources: AudioBufferSourceNode[] = [];
    for (const [i, pan] of [-0.6, 0.6].entries()) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = i === 0 ? 1 : 0.985;
      let node: AudioNode = src;
      if (typeof ctx.createStereoPanner === 'function') {
        const p = ctx.createStereoPanner();
        p.pan.value = pan;
        node = src.connect(p);
      }
      node.connect(gain);
      src.start(t, i === 0 ? 0 : buf.duration / 2);
      sources.push(src);
    }
    return { key, gain, sources };
  }

  private fadeOut(v: BedVoice, seconds: number): void {
    const t = this.ctx.currentTime;
    v.gain.gain.cancelScheduledValues(t);
    v.gain.gain.setValueAtTime(v.gain.gain.value, t);
    v.gain.gain.linearRampToValueAtTime(0, t + seconds);
    for (const s of v.sources) s.stop(t + seconds + 0.05);
  }

  private switchBed(id: SoundscapeId): void {
    this.wantBed = `leito:${id}`;
    this.applyBed();
  }

  private applyBed(): void {
    const key = this.wantBed;
    if (!key || this.bed?.key === key) return;
    const buf = this.bedBuffer(key);
    if (!buf) return;
    if (this.bed) this.fadeOut(this.bed, BED_CROSSFADE);
    this.bed = this.startBed(key, buf, 1, this.bed ? BED_CROSSFADE : 1.5);
    this.bedSince = this.ctx.currentTime;
  }

  private setOverlay(id: OverlayId, level: number): void {
    this.wantOverlay.set(id, level);
    const v = this.overlays.get(id);
    const t = this.ctx.currentTime;
    if (level < 0.01) {
      if (v) {
        this.fadeOut(v, 1.5);
        this.overlays.delete(id);
      }
      return;
    }
    if (v) {
      v.gain.gain.setTargetAtTime(level, t, 0.4);
      return;
    }
    const buf = this.bedBuffer(`camada:${id}`);
    if (buf) this.overlays.set(id, this.startBed(`camada:${id}`, buf, level, 1.5));
  }

  /** Emissores ativos agora: os da paisagem e os das camadas ligadas (com peso pelo volume). */
  private activeEmitters(): Array<{ key: string; e: Emitter; weight: number }> {
    const s = this.state;
    if (!s) return [];
    const out = SOUNDSCAPES[s.paisagem].emissores.map((e, i) => ({ key: `${s.paisagem}:${i}`, e, weight: 1 }));
    for (const id of OVERLAY_IDS) {
      const lvl = s.camadas[id] ?? 0;
      if (lvl >= 0.05) OVERLAYS[id].emissores.forEach((e, i) => out.push({ key: `${id}:${i}`, e, weight: lvl }));
    }
    return out;
  }

  private tick(): void {
    const s = this.state;
    if (!s) return;
    const now = this.ctx.currentTime;
    for (const { key, e, weight } of this.activeEmitters()) {
      const rate = emitterRate(e, s.periodo) * weight;
      let at = this.nextAt.get(key);
      if (at === undefined) {
        at = now + nextEmitterDelay(rate, this.random);
        this.nextAt.set(key, at);
      }
      if (now < at) continue;
      this.fire(e);
      this.nextAt.set(key, now + nextEmitterDelay(rate, this.random));
    }
    this.gust(now);
  }

  /** Toca um disparo agora (também usado pela página de teste). */
  fire(e: Pick<Emitter, 'tipo' | 'ganho' | 'espalhar'>): boolean {
    const now = this.ctx.currentTime;
    const notes = emitterNotes(e, this.random);
    const len = notes.reduce((m, n) => Math.max(m, n.t + n.dur), 0);
    const slot = this.pool.start(now, now + len);
    if (slot.id === null) return false;
    this.player.play(notes, this.out, now + 0.01, between(this.random(), 0.97, 1.03));
    this.fired[e.tipo] = (this.fired[e.tipo] ?? 0) + 1;
    return true;
  }

  /** Rajada: o leito sobe e volta, em momentos aleatórios (esconde a repetição do laço). */
  private gust(now: number): void {
    const s = this.state;
    const bed = this.bed;
    if (!s || !bed) return;
    const r = SOUNDSCAPES[s.paisagem].rajadas;
    // Sem rajada durante a troca cruzada (cortaria a rampa de entrada).
    if (r.porMinuto <= 0 || now - this.bedSince < BED_CROSSFADE + 0.5) return;
    if (this.nextGust === 0) this.nextGust = now + nextEmitterDelay(r.porMinuto, this.random);
    if (now < this.nextGust) return;
    const g = bed.gain.gain;
    const peak = 1 + r.profundidade * between(this.random(), 0.5, 1);
    const up = between(this.random(), 1, 2);
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(peak, now + up);
    g.linearRampToValueAtTime(1, now + up + between(this.random(), 1.5, 3));
    this.nextGust = now + up + 3 + nextEmitterDelay(r.porMinuto, this.random);
  }
}
