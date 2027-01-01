import type { Reward } from './cosmetics';
import { LORE } from './lore';
import { RECEITA_IDS } from './receitas';

/**
 * Achievements (phase 11, remade in phase 22): kept per profile, across every save. Each has a
 * tier, a category, a goal (for the progress bar) and maybe a cosmetic reward. Secret ones
 * show as "???" until unlocked.
 */
export type AchTier = 'bronze' | 'prata' | 'ouro';
export type AchCategory = 'jornada' | 'combate' | 'sobrevivencia' | 'corpo' | 'oficio' | 'mundo' | 'estilo';

export const TIER_LABEL: Record<AchTier, string> = { bronze: 'Bronze', prata: 'Prata', ouro: 'Ouro' };
export const TIER_POINTS: Record<AchTier, number> = { bronze: 10, prata: 25, ouro: 50 };
export const CATEGORY_LABEL: Record<AchCategory, string> = {
  jornada: 'Jornada',
  combate: 'Combate',
  sobrevivencia: 'Sobrevivência',
  corpo: 'Corpo e evolução',
  oficio: 'Ofícios',
  mundo: 'Mundo e aldeias',
  estilo: 'Estilo e amigos',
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
  a('nivel10', '⭐', 'Crescendo', 'Chegue ao nível 10.', 'bronze', 'jornada', 10),
  a('nivel20', '🌟', 'Veterano', 'Chegue ao nível 20.', 'prata', 'jornada', 20),
  a('nivel30', '💫', 'Ápice', 'Chegue ao nível 30.', 'ouro', 'jornada', 30),
  a('ato1', '🌾', 'O Vale livre', 'Termine o Ato 1.', 'bronze', 'jornada'),
  a('ato2', '❄️', 'Gelo e brasa', 'Termine o Ato 2.', 'prata', 'jornada', 1, frame('geloBrasa')),
  a('ato3', '🌌', 'A Fenda fechada', 'Termine o Ato 3.', 'ouro', 'jornada', 1, title('selador')),
  a('missoes5', '📜', 'Mão amiga', 'Entregue 5 missões.', 'bronze', 'jornada', 5),
  a('prestativo', '📜', 'Prestativo', 'Entregue 15 missões.', 'prata', 'jornada', 15),
  a('missoes40', '📚', 'Faz-tudo', 'Entregue 40 missões (somando todos os saves).', 'ouro', 'jornada', 40),
  a('diarias', '📌', 'Freguês do quadro', 'Cumpra 10 pedidos de quadro (somando todos os saves).', 'prata', 'jornada', 10),
  a('ngPlus', '🔁', 'Outra volta', 'Comece um Novo Jogo+.', 'ouro', 'jornada'),
  a('ng3', '♾️', 'Ciclo sem fim', 'Chegue ao terceiro ciclo do Novo Jogo+.', 'ouro', 'jornada', 3, { secret: true, ...palette('prisma') }),
  a('chocados3', '🥚', 'Ninhada', 'Choque 3 monstros (somando todos os saves).', 'prata', 'jornada', 3),
  a('conquistas40', '🏆', 'Colecionador', 'Desbloqueie 40 conquistas.', 'ouro', 'jornada', 40, frame('estrelas')),
  a('platina', '👑', 'Mestre de Verdelume', 'Desbloqueie todas as outras conquistas.', 'ouro', 'jornada', 83, { secret: true, ...title('mestre') }),

  // ---------- Combate ----------
  a('primeiraCaca', '🐾', 'Primeira caçada', 'Derrote um monstro selvagem.', 'bronze', 'combate'),
  a('cacador20', '🏹', 'De olho na trilha', 'Derrote 20 monstros selvagens.', 'bronze', 'combate', 20, title('cacador')),
  a('cacador', '🏹', 'Caçador', 'Derrote 50 monstros selvagens.', 'prata', 'combate', 50),
  a('lenda', '👑', 'Lenda dos ermos', 'Derrote 200 monstros selvagens.', 'ouro', 'combate', 200, title('lenda')),
  a('especies', '🔎', 'Conheço todos', 'Derrote pelo menos um de cada espécie selvagem.', 'prata', 'combate', 1),
  a('elite1', '★', 'Brilho estranho', 'Derrote uma elite.', 'bronze', 'combate'),
  a('elites', '★', 'Caçador de elites', 'Derrote 10 elites.', 'prata', 'combate', 10),
  a('elites40', '🌠', 'Estrela cadente', 'Derrote 40 elites.', 'ouro', 'combate', 40),
  a('chefe1', '🦁', 'Rugido', 'Vença um guardião pela primeira vez.', 'bronze', 'combate', 1, { reward: { kind: 'emote', id: 'rugir' } }),
  a('guardioes', '☠', 'Guardiões caídos', 'Derrote os três guardiões.', 'ouro', 'combate', 3, title('quebraGuardioes')),
  a('vazio', '🌑', 'Olhos no Vazio', 'Derrote o guardião do Vazio.', 'ouro', 'combate', 1, palette('abismo')),
  a('revanche', '⚔️', 'Sem medo', 'Vença uma revanche de chefe.', 'prata', 'combate'),
  a('esquivas', '💨', 'Escorregadio', 'Esquive 50 vezes.', 'bronze', 'combate', 50),
  a('esquivas500', '🌪️', 'Ninguém me pega', 'Esquive 500 vezes.', 'prata', 'combate', 500),
  a('fenda1', '🌀', 'Primeiro mergulho', 'Entre numa Fenda.', 'bronze', 'combate'),
  a('fendas5', '🌀', 'Fundo da Fenda', 'Vença a Fenda 5.', 'prata', 'combate', 5),
  a('fendas10', '🕳️', 'Sem fundo', 'Vença a Fenda 10.', 'ouro', 'combate', 10, title('mergulhador')),

  // ---------- Sobrevivência ----------
  a('comidas', '🍑', 'Bom de garfo', 'Coma 30 vezes.', 'bronze', 'sobrevivencia', 30),
  a('bebidas', '💧', 'Bem hidratado', 'Beba 30 vezes.', 'bronze', 'sobrevivencia', 30),
  a('descanso', '💤', 'Soneca merecida', 'Descanse 10 vezes.', 'bronze', 'sobrevivencia', 10),
  a('dias7', '🌅', 'Uma semana', 'Viva 7 dias num save.', 'bronze', 'sobrevivencia', 7),
  a('dias30', '🗓️', 'Um mês na trilha', 'Viva 30 dias num save.', 'prata', 'sobrevivencia', 30),
  a('dias100', '🌄', 'Sobrevivente', 'Viva 100 dias num save.', 'ouro', 'sobrevivencia', 100, title('sobrevivente')),
  a('desmaio', '😵', 'Levanta e sacode', 'Desmaie e volte para a luta.', 'bronze', 'sobrevivencia', 1, { secret: true }),
  a('hipotermia', '🥶', 'Picolé', 'Sobreviva a uma hipotermia.', 'bronze', 'sobrevivencia', 1, { secret: true }),
  a('hipertermia', '🥵', 'Torrado', 'Sobreviva a um superaquecimento.', 'bronze', 'sobrevivencia', 1, { secret: true }),
  a('brilhos200', '✦', 'Primeiro cofrinho', 'Junte 200 Brilhos.', 'bronze', 'sobrevivencia', 200),
  a('rico', '💰', 'Bolso cheio', 'Junte 2000 Brilhos.', 'prata', 'sobrevivencia', 2000),
  a('rico10k', '💎', 'Magnata', 'Junte 10000 Brilhos.', 'ouro', 'sobrevivencia', 10000, title('magnata')),

  // ---------- Corpo e evolução ----------
  a('mesclado', '🧬', 'Mesclado', 'Faça a primeira mesclagem.', 'bronze', 'corpo'),
  a('mescla2', '🧬', 'Meio caminho', 'Faça 2 mesclagens.', 'prata', 'corpo', 2),
  a('ancestral', '🌳', 'Ancestral', 'Complete as 4 mesclagens.', 'ouro', 'corpo', 4, title('ancestral')),
  a('mutante', '🧪', 'Mutante', 'Aceite a mutação de um chefe.', 'prata', 'corpo'),
  a('habilidades10', '🧠', 'Muitos truques', 'Tenha 10 níveis de habilidades aprendidos.', 'prata', 'corpo', 10),
  a('medalha', '🥉', 'No pódio', 'Ganhe uma medalha num campo de treino.', 'bronze', 'corpo'),
  a('podio', '🥇', 'Pódio', 'Ganhe ouro em 3 campos de treino.', 'prata', 'corpo', 3),
  a('podioTodos', '🏅', 'Atleta completo', 'Ganhe ouro em todos os campos de treino.', 'ouro', 'corpo', 6),
  a('nucleos', '🔮', 'Três núcleos', 'Choque monstros dos 3 núcleos (somando todos os saves).', 'prata', 'corpo', 3),
  a('bases', '🦎', 'Todas as formas', 'Choque monstros das 5 bases (somando todos os saves).', 'ouro', 'corpo', 5, palette('aurora')),

  // ---------- Ofícios ----------
  a('forjador', '⚒️', 'Mãos de ferreiro', 'Forje uma peça.', 'bronze', 'oficio'),
  a('forja10', '🔨', 'Bigorna quente', 'Forje 10 peças.', 'prata', 'oficio', 10),
  a('epico', '🟪', 'Peça épica', 'Tenha uma peça épica.', 'prata', 'oficio'),
  a('lendario', '🟧', 'Lendário', 'Tenha uma peça lendária.', 'ouro', 'oficio', 1, palette('ouro')),
  a('runico', '🔣', 'Palavra rúnica', 'Ative uma palavra rúnica.', 'prata', 'oficio'),
  a('mineiro', '⛏️', 'Pé no veio', 'Minere 10 veios.', 'bronze', 'oficio', 10),
  a('mineiro50', '⛰️', 'Rocha viva', 'Minere 50 veios.', 'prata', 'oficio', 50),

  // ---------- Mundo e aldeias ----------
  a('aldeias', '🏘️', 'Viajante', 'Visite as 3 aldeias.', 'bronze', 'mundo', 3, title('viajante')),
  a('naturalista', '📖', 'Naturalista', 'Encontre todas as espécies selvagens.', 'prata', 'mundo', 1, frame('folhas')),
  a('totens', '🔥', 'Acendedor de totens', 'Acenda todos os totens.', 'prata', 'mundo', 12),
  a('cartografo', '🗺️', 'Explorador', 'Revele 40% do mapa.', 'bronze', 'mundo', 40),
  a('cartografo80', '🧭', 'Cartógrafo', 'Revele 80% do mapa.', 'ouro', 'mundo', 80, title('cartografo')),
  a('amigos', '🤝', 'Amigo de todos', 'Seja Amigo das 3 aldeias.', 'prata', 'mundo', 3),
  a('heroi', '🏅', 'Herói da aldeia', 'Seja Herói de uma aldeia.', 'prata', 'mundo'),
  a('herois', '🎖️', 'Herói das três aldeias', 'Seja Herói das 3 aldeias.', 'ouro', 'mundo', 3, title('herois')),
  a('vizinhos', '👋', 'Bom vizinho', 'Converse com todos os moradores das aldeias.', 'bronze', 'mundo', 6),
  a('construtor', '🧱', 'Primeiro tijolo', 'Ajude a construir algo numa aldeia.', 'bronze', 'mundo', 1, title('construtor')),
  a('construtor6', '🏗️', 'Mestre de obras', 'Termine todas as obras das 3 aldeias.', 'ouro', 'mundo', 6),
  a('defensor', '🛡️', 'Muralha viva', 'Defenda uma aldeia de um ataque.', 'bronze', 'mundo'),
  a('defensor3', '🏰', 'Guardião das aldeias', 'Defenda as 3 aldeias.', 'prata', 'mundo', 3),
  a('festa', '🎉', 'Alma da festa', 'Leve as 3 aldeias até a festa.', 'ouro', 'mundo', 3, { ...title('almaDaFesta') }),
  a('pedidos', '📋', 'Pedidos da vila', 'Cumpra 10 pedidos dos quadros das aldeias (somando todos os saves).', 'prata', 'mundo', 10, palette('festa')),
  a('escolhas', '🗨️', 'Tenho opinião', 'Faça 3 escolhas em conversas.', 'bronze', 'mundo', 3),

  // ---------- Estilo e amigos ----------
  a('emote1', '👋', 'Oi!', 'Faça um emote.', 'bronze', 'estilo'),
  a('dancarino', '🕺', 'Pé de valsa', 'Faça 30 emotes.', 'prata', 'estilo', 30, { reward: { kind: 'emote', id: 'girar' } }),
  a('fotografo', '📷', 'Olha o passarinho', 'Salve uma foto.', 'bronze', 'estilo', 1, frame('simples')),
  a('fotos20', '🖼️', 'Álbum cheio', 'Salve 20 fotos.', 'prata', 'estilo', 20, frame('dourada')),
  a('cartao', '🪪', 'Cartão de visita', 'Salve o cartão do monstro.', 'bronze', 'estilo'),
  a('titulo', '🏷️', 'Nome e sobrenome', 'Escolha um título para o cartão.', 'bronze', 'estilo'),
  a('coop', '🎮', 'Dupla dinâmica', 'Jogue com alguém no co-op local.', 'prata', 'estilo'),
  a('duelo', '🥊', 'Vencedor do ringue', 'Vença um duelo no ringue.', 'bronze', 'estilo'),
  a('rede', '📡', 'Visita na rede', 'Entre numa sala pela rede local.', 'prata', 'estilo', 1, { secret: true }),
  a('festaFrame', '🎊', 'Confete', 'Veja a festa de uma aldeia.', 'bronze', 'estilo', 1, { secret: true, ...frame('festa') }),

  // ---------- Fases 36 a 38 (v4): acessórios do editor de aparência saem destas e das acima (data/aparencia.ts) ----------
  a('ato4', '🌫️', 'Os Ecos', 'Termine o Ato 4.', 'prata', 'jornada'),
  a('ato5', '💓', 'O Coração', 'Chegue a um final da campanha.', 'ouro', 'jornada'),
  a('finais2', '🔀', 'Outro caminho', 'Veja 2 finais diferentes.', 'ouro', 'jornada', 2),
  a('finaisTodos', '🌈', 'Todos os caminhos', 'Veja os 4 finais.', 'ouro', 'jornada', 4, { secret: true }),
  a('companheiro1', '🐾', 'Amigo selvagem', 'Ande com um companheiro selvagem.', 'bronze', 'estilo'),
  a('ajudante', '🤲', 'Mão estendida', 'Ajude 10 selvagens em apuros.', 'prata', 'estilo', 10),
  a('cozinheiro', '🍳', 'Cozinheiro de campo', 'Cozinhe 10 pratos ou poções.', 'bronze', 'oficio', 10),
  a('alquimista', '⚗️', 'Alquimista', 'Aprenda todas as receitas.', 'ouro', 'oficio', 13),
  a('confidente', '💞', 'Confidente', 'Chegue a 5 corações com um morador.', 'prata', 'mundo', 5),
  a('querido', '🏡', 'Querido da vila', 'Tenha 2 corações com todos os 12 moradores.', 'ouro', 'mundo', 12),
  a('lore10', '📜', 'Leitor de pedras', 'Abra 10 páginas do diário de lore.', 'prata', 'mundo', 10),
  a('loreTodo', '📚', 'Cronista', 'Abra todas as páginas do diário de lore.', 'ouro', 'mundo', 25),
  a('desafio1', '🗓️', 'Desafiante', 'Jogue um desafio da semana.', 'bronze', 'combate'),
  a('corrida', '⏱️', 'Sem respirar', 'Termine a corrida de chefes.', 'ouro', 'combate'),
  a('semFim20', '🪁', 'Sem chão', 'Vença o andar 20 da Fenda sem fim.', 'ouro', 'combate', 20),
  a('bestiarioCompleto', '🧐', 'Bestiário completo', 'Alcance os 3 marcos de todas as criaturas.', 'ouro', 'combate'),
];

export const ACHIEVEMENT_MAP = new Map(ACHIEVEMENTS.map((d) => [d.id, d]));

// "All the others": the goal follows the list.
ACHIEVEMENT_MAP.get('platina')!.goal = ACHIEVEMENTS.length - 1;
// Fases 36 e 37: as metas seguem as listas.
ACHIEVEMENT_MAP.get('loreTodo')!.goal = LORE.length;
ACHIEVEMENT_MAP.get('alquimista')!.goal = RECEITA_IDS.length;
