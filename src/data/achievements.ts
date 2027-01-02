import type { Reward } from './cosmetics';
import { LORE } from './lore';
import { RECEITA_IDS } from './receitas';

import { L, ativarTextos } from '../i18n';
/**
 * Achievements (phase 11, remade in phase 22): kept per profile, across every save. Each has a
 * tier, a category, a goal (for the progress bar) and maybe a cosmetic reward. Secret ones
 * show as "???" until unlocked.
 */
export type AchTier = 'bronze' | 'prata' | 'ouro';
export type AchCategory = 'jornada' | 'combate' | 'sobrevivencia' | 'corpo' | 'oficio' | 'mundo' | 'estilo';

export const TIER_LABEL: Record<AchTier, string> = {
  bronze: L('conquistas.achievements.tierLabel.bronze'),
  prata: L('conquistas.achievements.tierLabel.prata'),
  ouro: L('conquistas.achievements.tierLabel.ouro'),
};
export const TIER_POINTS: Record<AchTier, number> = { bronze: 10, prata: 25, ouro: 50 };
export const CATEGORY_LABEL: Record<AchCategory, string> = {
  jornada: L('conquistas.achievements.categoryLabel.jornada'),
  combate: L('conquistas.achievements.categoryLabel.combate'),
  sobrevivencia: L('conquistas.achievements.categoryLabel.sobrevivencia'),
  corpo: L('conquistas.achievements.categoryLabel.corpo'),
  oficio: L('conquistas.achievements.categoryLabel.oficio'),
  mundo: L('conquistas.achievements.categoryLabel.mundo'),
  estilo: L('conquistas.achievements.categoryLabel.estilo'),
};

export interface AchievementDef {
  id: string;
  name: string;
  icon: string;
  description: string;
  tier: AchTier;
  cat: AchCategory;
  /** Number to reach (the progress bar); 1 for yes/no ones. */
  goal: number;
  secret?: boolean;
  reward?: Reward;
}

type Extra = { secret?: boolean; reward?: Reward };
const a = (id: string, icon: string, name: string, description: string, tier: AchTier, cat: AchCategory, goal = 1, extra: Extra = {}): AchievementDef => ({
  id,
  icon,
  name,
  description,
  tier,
  cat,
  goal,
  ...extra,
});
const title = (id: string): Extra => ({ reward: { kind: 'titulo', id } });
const frame = (id: string): Extra => ({ reward: { kind: 'moldura', id } });
const palette = (id: string): Extra => ({ reward: { kind: 'paleta', id } });

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  // ---------- Jornada ----------
  a('nivel10', '⭐', L('conquistas.achievements.nivel10.name'), L('conquistas.achievements.nivel10.description'), 'bronze', 'jornada', 10),
  a('nivel20', '🌟', L('conquistas.achievements.nivel20.name'), L('conquistas.achievements.nivel20.description'), 'prata', 'jornada', 20),
  a('nivel30', '💫', L('conquistas.achievements.nivel30.name'), L('conquistas.achievements.nivel30.description'), 'ouro', 'jornada', 30),
  a('ato1', '🌾', L('conquistas.achievements.ato1.name'), L('conquistas.achievements.ato1.description'), 'bronze', 'jornada'),
  a('ato2', '❄️', L('conquistas.achievements.ato2.name'), L('conquistas.achievements.ato2.description'), 'prata', 'jornada', 1, frame('geloBrasa')),
  a('ato3', '🌌', L('conquistas.achievements.ato3.name'), L('conquistas.achievements.ato3.description'), 'ouro', 'jornada', 1, title('selador')),
  a('missoes5', '📜', L('conquistas.achievements.missoes5.name'), L('conquistas.achievements.missoes5.description'), 'bronze', 'jornada', 5),
  a('prestativo', '📜', L('conquistas.achievements.prestativo.name'), L('conquistas.achievements.prestativo.description'), 'prata', 'jornada', 15),
  a('missoes40', '📚', L('conquistas.achievements.missoes40.name'), L('conquistas.achievements.missoes40.description'), 'ouro', 'jornada', 40),
  a('diarias', '📌', L('conquistas.achievements.diarias.name'), L('conquistas.achievements.diarias.description'), 'prata', 'jornada', 10),
  a('ngPlus', '🔁', L('conquistas.achievements.ngPlus.name'), L('conquistas.achievements.ngPlus.description'), 'ouro', 'jornada'),
  a('ng3', '♾️', L('conquistas.achievements.ng3.name'), L('conquistas.achievements.ng3.description'), 'ouro', 'jornada', 3, {
    secret: true,
    ...palette('prisma'),
  }),
  a('chocados3', '🥚', L('conquistas.achievements.chocados3.name'), L('conquistas.achievements.chocados3.description'), 'prata', 'jornada', 3),
  a(
    'conquistas40',
    '🏆',
    L('conquistas.achievements.conquistas40.name'),
    L('conquistas.achievements.conquistas40.description'),
    'ouro',
    'jornada',
    40,
    frame('estrelas'),
  ),
  a('platina', '👑', L('conquistas.achievements.platina.name'), L('conquistas.achievements.platina.description'), 'ouro', 'jornada', 83, {
    secret: true,
    ...title('mestre'),
  }),

  // ---------- Combate ----------
  a('primeiraCaca', '🐾', L('conquistas.achievements.primeiraCaca.name'), L('conquistas.achievements.primeiraCaca.description'), 'bronze', 'combate'),
  a(
    'cacador20',
    '🏹',
    L('conquistas.achievements.cacador20.name'),
    L('conquistas.achievements.cacador20.description'),
    'bronze',
    'combate',
    20,
    title('cacador'),
  ),
  a('cacador', '🏹', L('conquistas.achievements.cacador.name'), L('conquistas.achievements.cacador.description'), 'prata', 'combate', 50),
  a('lenda', '👑', L('conquistas.achievements.lenda.name'), L('conquistas.achievements.lenda.description'), 'ouro', 'combate', 200, title('lenda')),
  a('especies', '🔎', L('conquistas.achievements.especies.name'), L('conquistas.achievements.especies.description'), 'prata', 'combate', 1),
  a('elite1', '★', L('conquistas.achievements.elite1.name'), L('conquistas.achievements.elite1.description'), 'bronze', 'combate'),
  a('elites', '★', L('conquistas.achievements.elites.name'), L('conquistas.achievements.elites.description'), 'prata', 'combate', 10),
  a('elites40', '🌠', L('conquistas.achievements.elites40.name'), L('conquistas.achievements.elites40.description'), 'ouro', 'combate', 40),
  a('chefe1', '🦁', L('conquistas.achievements.chefe1.name'), L('conquistas.achievements.chefe1.description'), 'bronze', 'combate', 1, {
    reward: { kind: 'emote', id: 'rugir' },
  }),
  a(
    'guardioes',
    '☠',
    L('conquistas.achievements.guardioes.name'),
    L('conquistas.achievements.guardioes.description'),
    'ouro',
    'combate',
    3,
    title('quebraGuardioes'),
  ),
  a('vazio', '🌑', L('conquistas.achievements.vazio.name'), L('conquistas.achievements.vazio.description'), 'ouro', 'combate', 1, palette('abismo')),
  a('revanche', '⚔️', L('conquistas.achievements.revanche.name'), L('conquistas.achievements.revanche.description'), 'prata', 'combate'),
  a('esquivas', '💨', L('conquistas.achievements.esquivas.name'), L('conquistas.achievements.esquivas.description'), 'bronze', 'combate', 50),
  a('esquivas500', '🌪️', L('conquistas.achievements.esquivas500.name'), L('conquistas.achievements.esquivas500.description'), 'prata', 'combate', 500),
  a('fenda1', '🌀', L('conquistas.achievements.fenda1.name'), L('conquistas.achievements.fenda1.description'), 'bronze', 'combate'),
  a('fendas5', '🌀', L('conquistas.achievements.fendas5.name'), L('conquistas.achievements.fendas5.description'), 'prata', 'combate', 5),
  a(
    'fendas10',
    '🕳️',
    L('conquistas.achievements.fendas10.name'),
    L('conquistas.achievements.fendas10.description'),
    'ouro',
    'combate',
    10,
    title('mergulhador'),
  ),

  // ---------- Sobrevivência ----------
  a('comidas', '🍑', L('conquistas.achievements.comidas.name'), L('conquistas.achievements.comidas.description'), 'bronze', 'sobrevivencia', 30),
  a('bebidas', '💧', L('conquistas.achievements.bebidas.name'), L('conquistas.achievements.bebidas.description'), 'bronze', 'sobrevivencia', 30),
  a('descanso', '💤', L('conquistas.achievements.descanso.name'), L('conquistas.achievements.descanso.description'), 'bronze', 'sobrevivencia', 10),
  a('dias7', '🌅', L('conquistas.achievements.dias7.name'), L('conquistas.achievements.dias7.description'), 'bronze', 'sobrevivencia', 7),
  a('dias30', '🗓️', L('conquistas.achievements.dias30.name'), L('conquistas.achievements.dias30.description'), 'prata', 'sobrevivencia', 30),
  a(
    'dias100',
    '🌄',
    L('conquistas.achievements.dias100.name'),
    L('conquistas.achievements.dias100.description'),
    'ouro',
    'sobrevivencia',
    100,
    title('sobrevivente'),
  ),
  a('desmaio', '😵', L('conquistas.achievements.desmaio.name'), L('conquistas.achievements.desmaio.description'), 'bronze', 'sobrevivencia', 1, {
    secret: true,
  }),
  a('hipotermia', '🥶', L('conquistas.achievements.hipotermia.name'), L('conquistas.achievements.hipotermia.description'), 'bronze', 'sobrevivencia', 1, {
    secret: true,
  }),
  a('hipertermia', '🥵', L('conquistas.achievements.hipertermia.name'), L('conquistas.achievements.hipertermia.description'), 'bronze', 'sobrevivencia', 1, {
    secret: true,
  }),
  a('brilhos200', '✦', L('conquistas.achievements.brilhos200.name'), L('conquistas.achievements.brilhos200.description'), 'bronze', 'sobrevivencia', 200),
  a('rico', '💰', L('conquistas.achievements.rico.name'), L('conquistas.achievements.rico.description'), 'prata', 'sobrevivencia', 2000),
  a(
    'rico10k',
    '💎',
    L('conquistas.achievements.rico10k.name'),
    L('conquistas.achievements.rico10k.description'),
    'ouro',
    'sobrevivencia',
    10000,
    title('magnata'),
  ),

  // ---------- Corpo e evolução ----------
  a('mesclado', '🧬', L('conquistas.achievements.mesclado.name'), L('conquistas.achievements.mesclado.description'), 'bronze', 'corpo'),
  a('mescla2', '🧬', L('conquistas.achievements.mescla2.name'), L('conquistas.achievements.mescla2.description'), 'prata', 'corpo', 2),
  a('ancestral', '🌳', L('conquistas.achievements.ancestral.name'), L('conquistas.achievements.ancestral.description'), 'ouro', 'corpo', 4, title('ancestral')),
  a('mutante', '🧪', L('conquistas.achievements.mutante.name'), L('conquistas.achievements.mutante.description'), 'prata', 'corpo'),
  a('habilidades10', '🧠', L('conquistas.achievements.habilidades10.name'), L('conquistas.achievements.habilidades10.description'), 'prata', 'corpo', 10),
  a('medalha', '🥉', L('conquistas.achievements.medalha.name'), L('conquistas.achievements.medalha.description'), 'bronze', 'corpo'),
  a('podio', '🥇', L('conquistas.achievements.podio.name'), L('conquistas.achievements.podio.description'), 'prata', 'corpo', 3),
  a('podioTodos', '🏅', L('conquistas.achievements.podioTodos.name'), L('conquistas.achievements.podioTodos.description'), 'ouro', 'corpo', 6),
  a('nucleos', '🔮', L('conquistas.achievements.nucleos.name'), L('conquistas.achievements.nucleos.description'), 'prata', 'corpo', 3),
  a('bases', '🦎', L('conquistas.achievements.bases.name'), L('conquistas.achievements.bases.description'), 'ouro', 'corpo', 5, palette('aurora')),

  // ---------- Ofícios ----------
  a('forjador', '⚒️', L('conquistas.achievements.forjador.name'), L('conquistas.achievements.forjador.description'), 'bronze', 'oficio'),
  a('forja10', '🔨', L('conquistas.achievements.forja10.name'), L('conquistas.achievements.forja10.description'), 'prata', 'oficio', 10),
  a('epico', '🟪', L('conquistas.achievements.epico.name'), L('conquistas.achievements.epico.description'), 'prata', 'oficio'),
  a('lendario', '🟧', L('conquistas.achievements.lendario.name'), L('conquistas.achievements.lendario.description'), 'ouro', 'oficio', 1, palette('ouro')),
  a('runico', '🔣', L('conquistas.achievements.runico.name'), L('conquistas.achievements.runico.description'), 'prata', 'oficio'),
  a('mineiro', '⛏️', L('conquistas.achievements.mineiro.name'), L('conquistas.achievements.mineiro.description'), 'bronze', 'oficio', 10),
  a('mineiro50', '⛰️', L('conquistas.achievements.mineiro50.name'), L('conquistas.achievements.mineiro50.description'), 'prata', 'oficio', 50),

  // ---------- Mundo e aldeias ----------
  a('aldeias', '🏘️', L('conquistas.achievements.aldeias.name'), L('conquistas.achievements.aldeias.description'), 'bronze', 'mundo', 3, title('viajante')),
  a(
    'naturalista',
    '📖',
    L('conquistas.achievements.naturalista.name'),
    L('conquistas.achievements.naturalista.description'),
    'prata',
    'mundo',
    1,
    frame('folhas'),
  ),
  a('totens', '🔥', L('conquistas.achievements.totens.name'), L('conquistas.achievements.totens.description'), 'prata', 'mundo', 12),
  a('cartografo', '🗺️', L('conquistas.achievements.cartografo.name'), L('conquistas.achievements.cartografo.description'), 'bronze', 'mundo', 40),
  a(
    'cartografo80',
    '🧭',
    L('conquistas.achievements.cartografo80.name'),
    L('conquistas.achievements.cartografo80.description'),
    'ouro',
    'mundo',
    80,
    title('cartografo'),
  ),
  a('amigos', '🤝', L('conquistas.achievements.amigos.name'), L('conquistas.achievements.amigos.description'), 'prata', 'mundo', 3),
  a('heroi', '🏅', L('conquistas.achievements.heroi.name'), L('conquistas.achievements.heroi.description'), 'prata', 'mundo'),
  a('herois', '🎖️', L('conquistas.achievements.herois.name'), L('conquistas.achievements.herois.description'), 'ouro', 'mundo', 3, title('herois')),
  a('vizinhos', '👋', L('conquistas.achievements.vizinhos.name'), L('conquistas.achievements.vizinhos.description'), 'bronze', 'mundo', 6),
  a(
    'construtor',
    '🧱',
    L('conquistas.achievements.construtor.name'),
    L('conquistas.achievements.construtor.description'),
    'bronze',
    'mundo',
    1,
    title('construtor'),
  ),
  a('construtor6', '🏗️', L('conquistas.achievements.construtor6.name'), L('conquistas.achievements.construtor6.description'), 'ouro', 'mundo', 6),
  a('defensor', '🛡️', L('conquistas.achievements.defensor.name'), L('conquistas.achievements.defensor.description'), 'bronze', 'mundo'),
  a('defensor3', '🏰', L('conquistas.achievements.defensor3.name'), L('conquistas.achievements.defensor3.description'), 'prata', 'mundo', 3),
  a('festa', '🎉', L('conquistas.achievements.festa.name'), L('conquistas.achievements.festa.description'), 'ouro', 'mundo', 3, { ...title('almaDaFesta') }),
  a('pedidos', '📋', L('conquistas.achievements.pedidos.name'), L('conquistas.achievements.pedidos.description'), 'prata', 'mundo', 10, palette('festa')),
  a('escolhas', '🗨️', L('conquistas.achievements.escolhas.name'), L('conquistas.achievements.escolhas.description'), 'bronze', 'mundo', 3),

  // ---------- Estilo e amigos ----------
  a('emote1', '👋', L('conquistas.achievements.emote1.name'), L('conquistas.achievements.emote1.description'), 'bronze', 'estilo'),
  a('dancarino', '🕺', L('conquistas.achievements.dancarino.name'), L('conquistas.achievements.dancarino.description'), 'prata', 'estilo', 30, {
    reward: { kind: 'emote', id: 'girar' },
  }),
  a(
    'fotografo',
    '📷',
    L('conquistas.achievements.fotografo.name'),
    L('conquistas.achievements.fotografo.description'),
    'bronze',
    'estilo',
    1,
    frame('simples'),
  ),
  a('fotos20', '🖼️', L('conquistas.achievements.fotos20.name'), L('conquistas.achievements.fotos20.description'), 'prata', 'estilo', 20, frame('dourada')),
  a('cartao', '🪪', L('conquistas.achievements.cartao.name'), L('conquistas.achievements.cartao.description'), 'bronze', 'estilo'),
  a('titulo', '🏷️', L('conquistas.achievements.titulo.name'), L('conquistas.achievements.titulo.description'), 'bronze', 'estilo'),
  a('coop', '🎮', L('conquistas.achievements.coop.name'), L('conquistas.achievements.coop.description'), 'prata', 'estilo'),
  a('duelo', '🥊', L('conquistas.achievements.duelo.name'), L('conquistas.achievements.duelo.description'), 'bronze', 'estilo'),
  a('rede', '📡', L('conquistas.achievements.rede.name'), L('conquistas.achievements.rede.description'), 'prata', 'estilo', 1, { secret: true }),
  a('festaFrame', '🎊', L('conquistas.achievements.festaFrame.name'), L('conquistas.achievements.festaFrame.description'), 'bronze', 'estilo', 1, {
    secret: true,
    ...frame('festa'),
  }),

  // ---------- Fases 36 a 38 (v4): acessórios do editor de aparência saem destas e das acima (data/aparencia.ts) ----------
  a('ato4', '🌫️', L('conquistas.achievements.ato4.name'), L('conquistas.achievements.ato4.description'), 'prata', 'jornada'),
  a('ato5', '💓', L('conquistas.achievements.ato5.name'), L('conquistas.achievements.ato5.description'), 'ouro', 'jornada'),
  a('finais2', '🔀', L('conquistas.achievements.finais2.name'), L('conquistas.achievements.finais2.description'), 'ouro', 'jornada', 2),
  a('finaisTodos', '🌈', L('conquistas.achievements.finaisTodos.name'), L('conquistas.achievements.finaisTodos.description'), 'ouro', 'jornada', 4, {
    secret: true,
  }),
  a('companheiro1', '🐾', L('conquistas.achievements.companheiro1.name'), L('conquistas.achievements.companheiro1.description'), 'bronze', 'estilo'),
  a('ajudante', '🤲', L('conquistas.achievements.ajudante.name'), L('conquistas.achievements.ajudante.description'), 'prata', 'estilo', 10),
  a('cozinheiro', '🍳', L('conquistas.achievements.cozinheiro.name'), L('conquistas.achievements.cozinheiro.description'), 'bronze', 'oficio', 10),
  a('alquimista', '⚗️', L('conquistas.achievements.alquimista.name'), L('conquistas.achievements.alquimista.description'), 'ouro', 'oficio', 13),
  a('confidente', '💞', L('conquistas.achievements.confidente.name'), L('conquistas.achievements.confidente.description'), 'prata', 'mundo', 5),
  a('querido', '🏡', L('conquistas.achievements.querido.name'), L('conquistas.achievements.querido.description'), 'ouro', 'mundo', 12),
  a('lore10', '📜', L('conquistas.achievements.lore10.name'), L('conquistas.achievements.lore10.description'), 'prata', 'mundo', 10),
  a('loreTodo', '📚', L('conquistas.achievements.loreTodo.name'), L('conquistas.achievements.loreTodo.description'), 'ouro', 'mundo', 25),
  a('desafio1', '🗓️', L('conquistas.achievements.desafio1.name'), L('conquistas.achievements.desafio1.description'), 'bronze', 'combate'),
  a('corrida', '⏱️', L('conquistas.achievements.corrida.name'), L('conquistas.achievements.corrida.description'), 'ouro', 'combate'),
  a('semFim20', '🪁', L('conquistas.achievements.semFim20.name'), L('conquistas.achievements.semFim20.description'), 'ouro', 'combate', 20),
  a(
    'bestiarioCompleto',
    '🧐',
    L('conquistas.achievements.bestiarioCompleto.name'),
    L('conquistas.achievements.bestiarioCompleto.description'),
    'ouro',
    'combate',
  ),
];

export const ACHIEVEMENT_MAP = new Map(ACHIEVEMENTS.map((d) => [d.id, d]));

// "All the others": the goal follows the list.
ACHIEVEMENT_MAP.get('platina')!.goal = ACHIEVEMENTS.length - 1;
// Fases 36 e 37: as metas seguem as listas.
ACHIEVEMENT_MAP.get('loreTodo')!.goal = LORE.length;
ACHIEVEMENT_MAP.get('alquimista')!.goal = RECEITA_IDS.length;

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(TIER_LABEL, TIER_POINTS, CATEGORY_LABEL, ACHIEVEMENTS, ACHIEVEMENT_MAP);
