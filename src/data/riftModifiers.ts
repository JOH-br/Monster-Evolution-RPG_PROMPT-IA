import { L, ativarTextos } from '../i18n';
/**
 * Modificadores diários das Fendas (phase 32): uma regra extra por dia do jogo, a mesma para todos.
 * Cada um muda o plano da Fenda (onda, selvagens, tempo ou recompensa); ver riftPlan em systems/endgame.
 */
export type RiftModifierId = 'sangueQuente' | 'enxame' | 'elite' | 'cronometro' | 'calmaria' | 'tesouro' | 'sabedoria';

export interface RiftModifierDef {
  id: RiftModifierId;
  name: string;
  icon: string;
  /** Uma linha para o jogador, no aviso de entrada. */
  text: string;
  /** Níveis somados a cada selvagem. */
  foeLevel: number;
  /** Selvagens a mais (ou a menos) em cada onda. */
  foesPerWave: number;
  /** Elites a mais em cada onda. */
  elitesPerWave: number;
  /** Multiplica o tempo das ondas. */
  timeMult: number;
  brilhosMult: number;
  xpMult: number;
}

const rule = (d: Partial<RiftModifierDef> & Pick<RiftModifierDef, 'id' | 'name' | 'icon' | 'text'>): RiftModifierDef => ({
  foeLevel: 0,
  foesPerWave: 0,
  elitesPerWave: 0,
  timeMult: 1,
  brilhosMult: 1,
  xpMult: 1,
  ...d,
});

export const RIFT_MODIFIERS: Record<RiftModifierId, RiftModifierDef> = {
  sangueQuente: rule({
    id: 'sangueQuente',
    name: L('mundo.riftModifiers.sangueQuente.name'),
    icon: '🔥',
    text: L('mundo.riftModifiers.sangueQuente.text'),
    foeLevel: 2,
    xpMult: 1.2,
  }),
  enxame: rule({ id: 'enxame', name: L('mundo.riftModifiers.enxame.name'), icon: '🐝', text: L('mundo.riftModifiers.enxame.text'), foesPerWave: 2 }),
  elite: rule({
    id: 'elite',
    name: L('mundo.riftModifiers.elite.name'),
    icon: '💎',
    text: L('mundo.riftModifiers.elite.text'),
    elitesPerWave: 1,
    brilhosMult: 1.3,
  }),
  cronometro: rule({
    id: 'cronometro',
    name: L('mundo.riftModifiers.cronometro.name'),
    icon: '⏱️',
    text: L('mundo.riftModifiers.cronometro.text'),
    timeMult: 0.7,
  }),
  calmaria: rule({
    id: 'calmaria',
    name: L('mundo.riftModifiers.calmaria.name'),
    icon: '🌙',
    text: L('mundo.riftModifiers.calmaria.text'),
    foesPerWave: -1,
    timeMult: 1.25,
  }),
  tesouro: rule({ id: 'tesouro', name: L('mundo.riftModifiers.tesouro.name'), icon: '💰', text: L('mundo.riftModifiers.tesouro.text'), brilhosMult: 1.6 }),
  sabedoria: rule({ id: 'sabedoria', name: L('mundo.riftModifiers.sabedoria.name'), icon: '📖', text: L('mundo.riftModifiers.sabedoria.text'), xpMult: 1.6 }),
};

export const RIFT_MODIFIER_IDS = Object.keys(RIFT_MODIFIERS) as RiftModifierId[];

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(RIFT_MODIFIERS, RIFT_MODIFIER_IDS);
