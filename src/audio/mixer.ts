/**
 * Mixagem (fase 29): categorias com volume próprio, ducking, limites de vozes simultâneas e a
 * predefinição de compressor para PC e celular. Puro: o `audioEngine` só aplica os números.
 */

export type Category = 'musica' | 'ambiente' | 'efeitos' | 'vozes' | 'interface';
export const CATEGORIES: readonly Category[] = ['musica', 'ambiente', 'efeitos', 'vozes', 'interface'];

/**
 * Volumes das Configurações. `master`, `music` e `sfx` existem desde a v3; `ambience`, `voice`
 * e `ui` são opcionais (entram quando as Configurações ganharem esses controles).
 */
export interface VolumeSettings {
  master: number;
  music: number;
  sfx: number;
  ambience?: number;
  voice?: number;
  ui?: number;
}

/** Ajuste fixo de mixagem por categoria (antes do controle do jogador). */
export const CATEGORY_TRIM: Record<Category, number> = {
  musica: 0.8,
  ambiente: 0.6,
  efeitos: 1,
  vozes: 0.9,
  interface: 0.7,
};

const vol = (v: number | undefined, fallback: number): number => {
  const x = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.max(0, Math.min(1, x));
};

/**
 * Volume de cada categoria (sem o mestre, que fica no nó mestre). Sem controles novos, o de
 * efeitos (`sfx`) vale para ambiente, vozes e interface, como sempre foi.
 */
export function categoryVolumes(v: VolumeSettings): Record<Category, number> {
  const sfx = vol(v.sfx, 0.8);
  return {
    musica: vol(v.music, 0.5) * CATEGORY_TRIM.musica,
    ambiente: vol(v.ambience, sfx) * CATEGORY_TRIM.ambiente,
    efeitos: sfx * CATEGORY_TRIM.efeitos,
    vozes: vol(v.voice, sfx) * CATEGORY_TRIM.vozes,
    interface: vol(v.ui, sfx) * CATEGORY_TRIM.interface,
  };
}

export const masterVolume = (v: VolumeSettings): number => vol(v.master, 0.8);

// ---------- Ducking ----------

export type DuckReason = 'golpePesado' | 'fala' | 'marcador';

/** Quanto cada motivo abaixa cada categoria (1 = não mexe). */
export const DUCK_RULES: Record<DuckReason, Partial<Record<Category, number>>> = {
  golpePesado: { musica: 0.35 },
  fala: { musica: 0.6, ambiente: 0.7 },
  marcador: { musica: 0.7 },
};

export const DUCK_ATTACK = 0.03;
export const DUCK_RELEASE = 0.4;

/** Fator de cada categoria com os motivos ativos: vale o menor (não multiplica, para não sumir). */
export function duckFactors(active: Iterable<DuckReason>): Record<Category, number> {
  const out: Record<Category, number> = { musica: 1, ambiente: 1, efeitos: 1, vozes: 1, interface: 1 };
  for (const reason of active) {
    for (const [cat, f] of Object.entries(DUCK_RULES[reason]) as Array<[Category, number]>) out[cat] = Math.min(out[cat], f);
  }
  return out;
}

/** Registro de motivos de ducking com prazo (segundos no relógio do áudio). */
export class DuckState {
  private readonly until = new Map<DuckReason, number>();

  add(reason: DuckReason, now: number, seconds: number): void {
    this.until.set(reason, Math.max(this.until.get(reason) ?? 0, now + seconds));
  }

  active(now: number): DuckReason[] {
    const out: DuckReason[] = [];
    for (const [r, t] of this.until) if (t > now) out.push(r);
    return out;
  }

  /** Quando acaba o último motivo ativo (ou `now` se nenhum). */
  endsAt(now: number): number {
    let end = now;
    for (const t of this.until.values()) if (t > now) end = Math.max(end, t);
    return end;
  }
}

// ---------- Limites de vozes ----------

export type VoiceGroup = 'efeitos' | 'ambiente' | 'vozes' | 'interface' | 'passos';

/** Sons ao mesmo tempo por grupo. Efeitos: 24 (contrato). */
export const VOICE_LIMITS: Record<VoiceGroup, number> = {
  efeitos: 24,
  ambiente: 8,
  vozes: 6,
  interface: 4,
  passos: 6,
};

/** Política acima do limite: descartar o novo ou roubar o mais antigo. */
export const VOICE_POLICY: Record<VoiceGroup, 'descartar' | 'roubar'> = {
  efeitos: 'descartar',
  ambiente: 'descartar',
  vozes: 'roubar',
  interface: 'descartar',
  passos: 'roubar',
};

/**
 * Conta os sons ativos de um grupo. `start` devolve o id do som novo (ou null se descartado) e
 * o id do som que deve parar (roubo), se houver.
 */
export class VoicePool {
  private readonly active = new Map<number, number>();
  private nextId = 1;

  constructor(
    readonly limit: number,
    readonly policy: 'descartar' | 'roubar',
  ) {}

  /** `now` e `end` em segundos; sons que já acabaram saem sozinhos. */
  start(now: number, end: number): { id: number | null; stolen: number | null } {
    this.prune(now);
    let stolen: number | null = null;
    if (this.active.size >= this.limit) {
      if (this.policy === 'descartar') return { id: null, stolen: null };
      // Rouba o que termina primeiro (o mais perto de acabar faz menos falta).
      let best: number | null = null;
      let bestEnd = Infinity;
      for (const [id, e] of this.active)
        if (e < bestEnd) {
          best = id;
          bestEnd = e;
        }
      if (best !== null) {
        this.active.delete(best);
        stolen = best;
      }
    }
    const id = this.nextId++;
    this.active.set(id, end);
    return { id, stolen };
  }

  stop(id: number): void {
    this.active.delete(id);
  }

  count(now: number): number {
    this.prune(now);
    return this.active.size;
  }

  private prune(now: number): void {
    for (const [id, e] of this.active) if (e <= now) this.active.delete(id);
  }
}

// ---------- Saída: compressor para PC e celular ----------

export type OutputProfile = 'pc' | 'celular';

export interface OutputPreset {
  /** Passa-altas no mestre (Hz). */
  highpass: number;
  compressor: { threshold: number; knee: number; ratio: number; attack: number; release: number };
  /** Ganho de compensação depois do compressor (dB). */
  makeupDb: number;
  limiter: { threshold: number; ratio: number; attack: number; release: number };
  /** Duração da resposta de impulso da caverna. */
  irPerfil: 'pc' | 'celular';
}

/**
 * Celular: o alto-falante não reproduz grave abaixo de ~110 Hz (só come margem e distorce), a
 * faixa dinâmica tem de ser menor (ambiente barulhento, volume baixo) e o pico fica abaixo de
 * -1 dBFS. Alvo de referência: -18 LUFS integrado.
 */
export const OUTPUT_PRESETS: Record<OutputProfile, OutputPreset> = {
  pc: {
    highpass: 25,
    compressor: { threshold: -16, knee: 6, ratio: 3, attack: 0.005, release: 0.15 },
    makeupDb: 1,
    limiter: { threshold: -1.5, ratio: 20, attack: 0.001, release: 0.08 },
    irPerfil: 'pc',
  },
  celular: {
    highpass: 110,
    compressor: { threshold: -24, knee: 10, ratio: 5, attack: 0.003, release: 0.2 },
    makeupDb: 4,
    limiter: { threshold: -1, ratio: 20, attack: 0.001, release: 0.06 },
    irPerfil: 'celular',
  },
};

export const dbToGain = (db: number): number => Math.pow(10, db / 20);

/** Perfil padrão pelo aparelho: toque sem mouse fino ou tela estreita = celular. */
export function perfilDeSaidaPadrao(env: { coarsePointer?: boolean; width?: number; userAgent?: string } = {}): OutputProfile {
  if (env.userAgent && /Android|iPhone|iPad|Mobile/i.test(env.userAgent)) return 'celular';
  if (env.coarsePointer && (env.width ?? 9999) < 1100) return 'celular';
  return 'pc';
}
