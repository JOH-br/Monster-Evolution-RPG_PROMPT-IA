import type { Game } from '../../game';
import type { SistemaDoJogo } from '../sistema';
import { ouvirCombate2 } from '../../systems/eventosCombate';
import { ouvirSons } from '../../audio/barramento';
import { RitmoDeVibracao, eventoDeDano, type EventoDeVibracao, type Vibracao } from '../../systems/vibracao';

/** O histórico de cada jogo, para a depuração. */
const porJogo = new WeakMap<Game, () => EventoDeVibracao[]>();
export const vibracoesDe = (jogo: Game): EventoDeVibracao[] => porJogo.get(jogo)?.() ?? [];

interface Atuador {
  playEffect?: (tipo: string, p: { duration: number; strongMagnitude: number; weakMagnitude: number; startDelay?: number }) => Promise<unknown>;
}

/**
 * Vibração (fase 39): sente o dano, os avisos de golpe, o aparo, a esquiva perfeita, o chefe e a
 * vitória. No controle usa o efeito "dual-rumble" do Gamepad; no celular, `navigator.vibrate`.
 * Desliga nas Configurações (Vibração).
 */
export function vibracao(): SistemaDoJogo<Game> & { historico(): EventoDeVibracao[] } {
  const ritmo = new RitmoDeVibracao();
  const historico: EventoDeVibracao[] = [];
  const cancelar: Array<() => void> = [];
  let vidaAntes: number | null = null;

  const tocar = (jogo: Game, ev: EventoDeVibracao): void => {
    const v = ritmo.pedir(ev, performance.now(), jogo.settings.access.vibracao);
    if (!v) return;
    historico.push(ev);
    if (historico.length > 20) historico.shift();
    aplicar(jogo, v);
  };

  const aplicar = (jogo: Game, v: Vibracao): void => {
    if (jogo.inputDevice === 'controle') {
      for (const pad of navigator.getGamepads?.() ?? []) {
        const a = (pad as (Gamepad & { vibrationActuator?: Atuador }) | null)?.vibrationActuator;
        if (a?.playEffect) void a.playEffect('dual-rumble', { duration: v.ms, strongMagnitude: v.forte, weakMagnitude: v.fraco }).catch(() => undefined);
      }
    } else if (jogo.inputDevice === 'toque' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(v.ms);
    }
  };

  return {
    id: 'vibracao',

    init(jogo) {
      porJogo.set(jogo, () => [...historico]);
      cancelar.push(
        ouvirCombate2((e) => {
          if (e.tipo === 'aviso') tocar(jogo, 'aviso');
          else if (e.tipo === 'aparoPerfeito' && e.defensor.lado === 'heroi' && e.defensor.id === 0) tocar(jogo, 'aparo');
          else if (e.tipo === 'esquivaPerfeita' && e.defensor.lado === 'heroi' && e.defensor.id === 0) tocar(jogo, 'esquiva');
        }),
        ouvirSons((s) => {
          if (s.tipo === 'chefe') tocar(jogo, 'chefe');
          else if (s.tipo === 'marcador' && s.kind === 'vitoria') tocar(jogo, 'vitoria');
        }),
      );
    },

    update(jogo, _dt, quadro) {
      const m = jogo.p1?.session?.monster;
      if (!m || !quadro.jogando) {
        vidaAntes = null;
        return;
      }
      if (vidaAntes !== null && m.hp < vidaAntes - 0.5) {
        const ev = eventoDeDano(vidaAntes - m.hp, m.maxHp, m.hp <= 0);
        if (ev) tocar(jogo, ev);
      }
      vidaAntes = m.hp;
    },

    aoEntrarNoMundo() {
      vidaAntes = null;
    },

    dispose() {
      for (const c of cancelar) c();
    },

    historico: () => [...historico],
  };
}
