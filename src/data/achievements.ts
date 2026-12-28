/** Achievements (phase 11): checked a few times a second, unlocked once, shown in the journal. */
export interface AchievementDef {
  id: string;
  name: string;
  icon: string;
  description: string;
}

const a = (id: string, icon: string, name: string, description: string): AchievementDef => ({ id, icon, name, description });

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  a('primeiraCaca', '🐾', 'Primeira caçada', 'Derrote um monstro selvagem.'),
  a('cacador', '🏹', 'Caçador', 'Derrote 50 monstros selvagens.'),
  a('lenda', '👑', 'Lenda dos ermos', 'Derrote 200 monstros selvagens.'),
  a('naturalista', '📖', 'Naturalista', 'Encontre todas as espécies selvagens.'),
  a('mesclado', '🧬', 'Mesclado', 'Faça a primeira mesclagem.'),
  a('ancestral', '🌳', 'Ancestral', 'Complete as 4 mesclagens.'),
  a('nivel10', '⭐', 'Crescendo', 'Chegue ao nível 10.'),
  a('nivel20', '🌟', 'Veterano', 'Chegue ao nível 20.'),
  a('nivel30', '💫', 'Ápice', 'Chegue ao nível 30.'),
  a('forjador', '⚒️', 'Mãos de ferreiro', 'Forje uma peça.'),
  a('lendario', '🟧', 'Lendário', 'Tenha uma peça lendária.'),
  a('runico', '🔣', 'Palavra rúnica', 'Ative uma palavra rúnica.'),
  a('podio', '🥇', 'Pódio', 'Ganhe ouro em 3 campos de treino.'),
  a('totens', '🔥', 'Acendedor de totens', 'Acenda todos os totens.'),
  a('cartografo', '🗺️', 'Cartógrafo', 'Revele 40% do mapa.'),
  a('amigos', '🤝', 'Amigo de todos', 'Seja Amigo das 3 aldeias.'),
  a('heroi', '🏅', 'Herói da aldeia', 'Seja Herói de uma aldeia.'),
  a('prestativo', '📜', 'Prestativo', 'Entregue 15 missões.'),
  a('rico', '💰', 'Bolso cheio', 'Junte 2000 Brilhos.'),
  a('ato1', '🌾', 'O Vale livre', 'Termine o Ato 1.'),
  a('ato2', '❄️', 'Gelo e brasa', 'Termine o Ato 2.'),
  a('ato3', '🌌', 'A Fenda fechada', 'Termine o Ato 3.'),
  a('elites', '★', 'Caçador de elites', 'Derrote 10 elites.'),
  a('guardioes', '☠', 'Guardiões caídos', 'Derrote os três guardiões.'),
  a('revanche', '⚔️', 'Sem medo', 'Vença uma revanche de chefe.'),
  a('mutante', '🧪', 'Mutante', 'Aceite a mutação de um chefe.'),
];
