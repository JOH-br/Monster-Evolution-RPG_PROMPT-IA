import { CAPITULOS, LORE, LORE_MAP, type CapituloLore, type LoreDef } from '../data/lore';
import { aprenderReceita } from './extrasState';
import type { Session } from './session';

/**
 * Diário de lore (fase 37). As páginas abrem pelo estado do save (bestiário, chefes, totens, aldeias,
 * missões) ou por evento do jogo (masmorras). Uma página pode ensinar uma receita.
 */

/** Se a fonte da página já foi cumprida neste save. */
export function fonteCumprida(s: Session, d: LoreDef): boolean {
  const f = d.fonte;
  switch (f.tipo) {
    case 'criatura':
      return (s.kills[f.especie] ?? 0) >= f.derrotados;
    case 'chefe':
      return (s.world.bossWins[f.boss] ?? 0) > 0;
    case 'totem':
      return s.world.totems.includes(f.totem);
    case 'aldeia':
      return s.world.villages.includes(f.village);
    case 'missao':
      return s.world.quests[f.quest]?.state === 'entregue';
    case 'evento':
      return false;
  }
}

function abrir(s: Session, d: LoreDef): boolean {
  if (s.extras.lore.includes(d.id)) return false;
  s.extras.lore.push(d.id);
  if (d.receita) aprenderReceita(s.extras, d.receita);
  return true;
}

/** Confere o save e abre as páginas novas (chamar de tempos em tempos). Devolve as que abriram agora. */
export function loreCheck(s: Session): LoreDef[] {
  const novas: LoreDef[] = [];
  for (const d of LORE) if (d.fonte.tipo !== 'evento' && !s.extras.lore.includes(d.id) && fonteCumprida(s, d) && abrir(s, d)) novas.push(d);
  return novas;
}

/** Abre uma página por evento (masmorras, agente MAPA). Devolve a página quando é nova. */
export function desbloquearLore(s: Session, id: string): LoreDef | null {
  const d = LORE_MAP.get(id);
  return d && abrir(s, d) ? d : null;
}

/** O diário organizado por capítulo, com as páginas abertas e as fechadas (com pista). */
export function diario(s: Session): Array<{ capitulo: CapituloLore; nome: string; paginas: Array<{ def: LoreDef; aberta: boolean }> }> {
  return (Object.keys(CAPITULOS) as CapituloLore[]).map((capitulo) => ({
    capitulo,
    nome: CAPITULOS[capitulo],
    paginas: LORE.filter((d) => d.capitulo === capitulo).map((def) => ({ def, aberta: s.extras.lore.includes(def.id) })),
  }));
}

export const loreTotal = (): number => LORE.length;
