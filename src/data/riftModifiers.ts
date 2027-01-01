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
  sangueQuente: rule({ id: 'sangueQuente', name: 'Sangue quente', icon: '🔥', text: 'Selvagens 2 níveis acima, e mais experiência.', foeLevel: 2, xpMult: 1.2 }),
  enxame: rule({ id: 'enxame', name: 'Enxame', icon: '🐝', text: 'Duas criaturas a mais em cada onda.', foesPerWave: 2 }),
  elite: rule({ id: 'elite', name: 'Elite', icon: '💎', text: 'Um elite em cada onda, e mais Brilhos.', elitesPerWave: 1, brilhosMult: 1.3 }),
  cronometro: rule({ id: 'cronometro', name: 'Cronômetro', icon: '⏱️', text: 'Ondas mais curtas: menos tempo para cada uma.', timeMult: 0.7 }),
  calmaria: rule({ id: 'calmaria', name: 'Calmaria', icon: '🌙', text: 'Uma criatura a menos por onda e mais tempo.', foesPerWave: -1, timeMult: 1.25 }),
  tesouro: rule({ id: 'tesouro', name: 'Tesouro', icon: '💰', text: 'Recompensa em Brilhos bem maior.', brilhosMult: 1.6 }),
  sabedoria: rule({ id: 'sabedoria', name: 'Sabedoria', icon: '📖', text: 'Recompensa em experiência bem maior.', xpMult: 1.6 }),
};

export const RIFT_MODIFIER_IDS = Object.keys(RIFT_MODIFIERS) as RiftModifierId[];
