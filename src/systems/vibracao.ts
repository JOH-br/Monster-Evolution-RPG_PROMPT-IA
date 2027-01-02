/**
 * Vibração (fase 39): no controle (efeito "dual-rumble" do Gamepad) e no celular (navigator.vibrate).
 * Puro: escolhe o padrão de cada evento e segura o ritmo (no máximo uma vibração a cada 120 ms, para
 * não virar um zumbido contínuo). Desligável nas Configurações.
 */
export type EventoDeVibracao = 'dano' | 'danoForte' | 'aviso' | 'aparo' | 'esquiva' | 'chefe' | 'vitoria' | 'desmaio';

export interface Vibracao {
  /** Duração (ms). */
  ms: number;
  /** Motor forte (grave) e fraco (agudo) do controle, de 0 a 1. */
  forte: number;
  fraco: number;
}

export const PADROES: Record<EventoDeVibracao, Vibracao> = {
  dano: { ms: 90, forte: 0.45, fraco: 0.25 },
  danoForte: { ms: 180, forte: 0.9, fraco: 0.4 },
  aviso: { ms: 60, forte: 0, fraco: 0.5 },
  aparo: { ms: 70, forte: 0.3, fraco: 0.8 },
  esquiva: { ms: 40, forte: 0, fraco: 0.35 },
  chefe: { ms: 320, forte: 0.7, fraco: 0.2 },
  vitoria: { ms: 160, forte: 0.3, fraco: 0.6 },
  desmaio: { ms: 400, forte: 1, fraco: 0.5 },
};

export const INTERVALO_MINIMO_MS = 120;

export class RitmoDeVibracao {
  private ultima = -Infinity;
  /** Devolve a vibração, ou null se está desligado ou veio cedo demais. `agora` em ms. */
  pedir(evento: EventoDeVibracao, agora: number, ligado: boolean): Vibracao | null {
    if (!ligado) return null;
    const v = PADROES[evento];
    // Dano forte e desmaio passam mesmo em cima de outra: é o que mais importa sentir.
    if (agora - this.ultima < INTERVALO_MINIMO_MS && evento !== 'danoForte' && evento !== 'desmaio') return null;
    this.ultima = agora;
    return v;
  }
}

/** Dano recebido -> evento (fração da vida máxima). */
export function eventoDeDano(perda: number, vidaMax: number, desmaiou: boolean): EventoDeVibracao | null {
  if (desmaiou) return 'desmaio';
  if (perda <= 0 || vidaMax <= 0) return null;
  return perda / vidaMax >= 0.15 ? 'danoForte' : 'dano';
}
