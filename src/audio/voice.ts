import { babblePlan, perfilDeVoz, type BabbleProfile, type SayOptions, type SpokenSyllable } from './babble';
import { creatureCallNotes, creatureVoiceFor, type CreatureCall } from './creatureVoice';
import { between, clamp } from './dsp';
import { VOICE_LIMITS, VoicePool } from './mixer';
import type { NotePlayer, PlayHandle } from './notePlayer';
import { notesLength } from './synthNotes';

/**
 * Vozes (fase 29): balbucio dos personagens e chamados das criaturas, na categoria "vozes".
 *
 * API para a fase 37 (CONTEÚDO):
 * ```ts
 * const fala = audio.voz.say(perfilDeVoz('moleiro'), 'Bom dia! Quer farinha?', {
 *   onSilaba: (s) => boca.abrir(s.abertura),   // mexe a boca a cada sílaba
 *   onFim: () => boca.fechar(),
 * });
 * fala.duracao;   // segundos (para sincronizar o texto)
 * fala.parar();   // ao fechar a caixa de diálogo
 * ```
 * Funciona antes do primeiro gesto também: sem AudioContext, não toca, mas devolve o plano e
 * chama os avisos de sílaba no tempo certo (a boca mexe mesmo sem som).
 */

export interface SayCallbacks {
  onSilaba?: (s: SpokenSyllable, indice: number) => void;
  onFim?: () => void;
}

export interface Fala {
  duracao: number;
  silabas: SpokenSyllable[];
  truncada: boolean;
  /** Tocou de verdade (havia contexto e espaço entre as vozes). */
  audivel: boolean;
  parar(): void;
}

export interface VoiceWiring {
  ctx: AudioContext;
  player: NotePlayer;
  out: AudioNode;
  /** Abaixa música e ambiente enquanto alguém fala. */
  duckForSpeech: (seconds: number) => void;
}

/** Falas ao mesmo tempo (a mais antiga é cortada). */
export const MAX_SPEAKERS = 2;

export class VoiceApi {
  private wiring: VoiceWiring | null = null;
  private readonly pool = new VoicePool(VOICE_LIMITS.vozes, 'roubar');
  private readonly speakers = new VoicePool(MAX_SPEAKERS, 'roubar');
  private readonly handles = new Map<number, () => void>();

  attach(w: VoiceWiring): void {
    this.wiring = w;
  }

  /** Perfil de voz de um personagem pelo id (os 12 prontos ou um estável gerado do id). */
  perfil(id: string): BabbleProfile {
    return perfilDeVoz(id);
  }

  say(perfil: BabbleProfile | string, texto: string, opts: SayOptions & SayCallbacks = {}): Fala {
    const profile = typeof perfil === 'string' ? perfilDeVoz(perfil) : perfil;
    const plan = babblePlan(profile, texto, opts);
    const timers: Array<ReturnType<typeof setTimeout>> = [];
    let handle: PlayHandle | null = null;
    let slotIds: number[] = [];
    let done = false;
    const w = this.wiring;
    const startDelay = 0.02;
    if (w && plan.notas.length) {
      const now = w.ctx.currentTime;
      const end = now + startDelay + plan.duracao;
      const sp = this.speakers.start(now, end);
      const vs = this.pool.start(now, end);
      for (const stolen of [sp.stolen, vs.stolen]) if (stolen !== null) this.handles.get(stolen)?.();
      handle = w.player.play(plan.notas, w.out, now + startDelay);
      slotIds = [sp.id!, vs.id!];
      const stop = () => handle?.stop();
      for (const id of slotIds) this.handles.set(id, stop);
      const ids = slotIds;
      timers.push(setTimeout(() => ids.forEach((id) => this.handles.delete(id)), (startDelay + plan.duracao) * 1000 + 100));
      w.duckForSpeech(plan.duracao + 0.2);
    }
    if (opts.onSilaba || opts.onFim) {
      plan.silabas.forEach((s, i) => timers.push(setTimeout(() => opts.onSilaba?.(s, i), (startDelay + s.t) * 1000)));
      timers.push(
        setTimeout(
          () => {
            done = true;
            opts.onFim?.();
          },
          (startDelay + plan.duracao) * 1000,
        ),
      );
    }
    const pool = this.pool;
    const speakers = this.speakers;
    const handles = this.handles;
    return {
      duracao: plan.duracao,
      silabas: plan.silabas,
      truncada: plan.truncada,
      audivel: handle !== null,
      parar() {
        for (const t of timers) clearTimeout(t);
        handle?.stop();
        pool.stop(slotIds[1]);
        speakers.stop(slotIds[0]);
        for (const id of slotIds) handles.delete(id);
        if (!done) {
          done = true;
          opts.onFim?.();
        }
      },
    };
  }

  /** Chamado de criatura (`ocioso`, `alerta`, `ataque`, `dor`, `desmaio`, `feliz`). */
  criatura(id: string, call: CreatureCall, opts: { volume?: number; pan?: number; distancia?: number } = {}): boolean {
    const w = this.wiring;
    if (!w) return false;
    // Distância: cai com o inverso, a partir de 4 m; além de 40 m não toca.
    const d = opts.distancia ?? 0;
    if (d > 40) return false;
    const att = d <= 4 ? 1 : 4 / d;
    const notes = creatureCallNotes(creatureVoiceFor(id), call, Math.random, { volume: (opts.volume ?? 1) * att, pan: clamp(opts.pan ?? 0, -1, 1) });
    const now = w.ctx.currentTime;
    const slot = this.pool.start(now, now + notesLength(notes));
    if (slot.stolen !== null) this.handles.get(slot.stolen)?.();
    const h = w.player.play(notes, w.out, now, between(Math.random(), 0.97, 1.03));
    if (slot.id !== null) {
      const id = slot.id;
      this.handles.set(id, () => h.stop());
      setTimeout(() => this.handles.delete(id), (h.end - now) * 1000 + 100);
    }
    return true;
  }

  ativas(): number {
    return this.wiring ? this.pool.count(this.wiring.ctx.currentTime) : 0;
  }
}
