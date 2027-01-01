/**
 * Ajudas dos testes das fases 36 a 38: deixar uma missão pronta para começar e cumprir o objetivo dela
 * pelo caminho de verdade (o mesmo evento ou estado que o jogo produz).
 */
import { expect } from 'vitest';
import { LUGARES_NOVOS, type LugarNovoId } from '../src/data/missoesV4';
import { NPCS } from '../src/data/npcs';
import { VILLAGES } from '../src/data/places';
import { QUEST_MAP, type QuestDef } from '../src/data/quests';
import { RECEITAS } from '../src/data/receitas';
import { ajudarSelvagem, convidarCompanheiro } from '../src/systems/companheiro';
import { cozinhar } from '../src/systems/culinaria';
import { addItem } from '../src/systems/inventory';
import { loreCheck } from '../src/systems/lore';
import { hatch } from '../src/systems/monster';
import { acceptQuest, questEvent, questTick, turnInOf, turnInQuest, type TurnInResult } from '../src/systems/quests';
import { createSession, type Session } from '../src/systems/session';
import { DAY_SECONDS } from '../src/systems/training';
import { hourOf } from '../src/systems/worldtime';
import { LORE } from '../src/data/lore';

export const novaSessao = (): Session => {
  const s = createSession(hatch('rubro', 77, 'bipede'));
  s.monster.level = 30;
  return s;
};

/** Um relógio (em segundos de jogo) que cai na hora pedida, no dia dado. */
export function relogioNaHora(h: number, dia = 3): number {
  for (let c = dia * DAY_SECONDS; c < (dia + 1) * DAY_SECONDS; c += 5) if (Math.floor(hourOf(c)) === h) return c;
  throw new Error(`sem hora ${h}`);
}

/** Preenche um lugar novo (como o agente MAPA fará) e devolve uma função que desfaz. */
export function comLugar(id: LugarNovoId, x = 300, z = -300): () => void {
  const antes = LUGARES_NOVOS[id];
  LUGARES_NOVOS[id] = { x, z, label: `Lugar ${id}` };
  return () => {
    LUGARES_NOVOS[id] = antes;
  };
}

/** Deixa a missão pronta para ser aceita: pré-requisitos entregues, escolhas feitas, corações e nível. */
export function prepararInicio(s: Session, d: QuestDef): void {
  for (const r of d.requires ?? []) {
    s.world.quests[r] = { id: r, state: 'entregue', progress: 1 };
    // A receita que a missão anterior ensina (como a torta de mel do c4_circulo) vem junto.
    const receita = QUEST_MAP.get(r)?.rewards.receita;
    if (receita && !s.extras.receitas.includes(receita)) s.extras.receitas.push(receita);
  }
  for (const c of d.requiresChoice ?? []) s.world.choices[c.quest] = c.option;
  if (d.minAfinidade && d.giver in NPCS)
    s.extras.afinidade[d.giver as keyof typeof NPCS] = { pontos: d.minAfinidade * 20, conversa: -1, presente: -1, ultimos: [], marcos: [] };
  if (d.minLevel) s.monster.level = Math.max(s.monster.level, d.minLevel);
}

/** Cumpre o objetivo pelo caminho de verdade. Devolve true quando a missão ficou "concluida". */
export function cumprir(s: Session, d: QuestDef): boolean {
  const o = d.objective;
  const tick = (x: number, z: number) => questTick(s, x, z);
  switch (o.type) {
    case 'vigiar': {
      // Fora da janela de horas não conta; dentro, conta.
      const fora = [...Array(24).keys()].find((h) => (o.de <= o.ate ? h < o.de || h >= o.ate : h >= o.ate && h < o.de))!;
      s.clock = relogioNaHora(fora);
      tick(o.x, o.z);
      expect(s.world.quests[d.id].state, `${d.id}: fora da hora`).toBe('ativa');
      s.clock = relogioNaHora(o.de);
      tick(o.x, o.z);
      break;
    }
    case 'explorar':
      tick(o.x + 100, o.z + 100);
      expect(s.world.quests[d.id].state).toBe('ativa');
      tick(o.x, o.z);
      break;
    case 'cozinhar': {
      const id = o.receita ?? 'espetoFruta';
      // Na campanha a receita tem de vir do próprio jogo (recompensa de uma missão anterior), não da ajuda.
      if (d.kind !== 'campanha' && !s.extras.receitas.includes(id)) s.extras.receitas.push(id);
      for (let i = 0; i < o.count; i++) {
        for (const [item, n] of RECEITAS[id].ingredientes) addItem(s.inventory, item, n);
        const r = cozinhar(s, id, RECEITAS[id].estacao);
        expect(r.ok, r.message).toBe(true);
        questEvent(s, { type: 'cook', receita: id });
      }
      break;
    }
    case 'escoltar': {
      const e = s.world.escort!;
      expect(e.quest).toBe(d.id);
      const dest = o.to === 'clareira' ? { x: NPCS.mercador.x, z: NPCS.mercador.z } : VILLAGES[o.to];
      e.x = dest.x;
      e.z = dest.z;
      tick(dest.x, dest.z);
      break;
    }
    case 'totem':
      s.world.totems.push(o.totem);
      tick(0, 0);
      break;
    case 'cacar':
      for (let i = 0; i < o.count; i++)
        questEvent(s, { type: 'kill', species: o.species ?? 'rasteiro', level: Math.max(30, o.minLevel ?? 1), biome: o.biome ?? 'verdejante' });
      break;
    case 'chefe':
      questEvent(s, { type: 'boss', boss: o.boss });
      break;
    case 'companheiro': {
      tick(0, 0);
      // Sem companheiro, não conta (no NG+ o companheiro da volta anterior continua junto).
      if (!s.extras.companheiro) expect(s.world.quests[d.id].state).toBe('ativa');
      addItem(s.inventory, 'erva', 1);
      ajudarSelvagem(s, { id: 5, species: 'rasteiro', level: 5 }, 'ferido');
      convidarCompanheiro(s, s.extras.ajudados[s.extras.ajudados.length - 1].uid, 0, 0, true);
      tick(0, 0);
      break;
    }
    case 'forjar':
      questEvent(s, { type: 'forge', rarity: o.minRarity === 'lendario' ? 'lendario' : 'epico' });
      break;
    case 'ajudar':
      for (let i = 0; i < o.count; i++) {
        addItem(s.inventory, 'erva', 1);
        const r = ajudarSelvagem(s, { id: 100 + i, species: o.species ?? 'rasteiro', level: 5 }, 'ferido');
        expect(r.ok).toBe(true);
        questEvent(s, { type: 'help', species: o.species ?? 'rasteiro' });
      }
      break;
    case 'falar':
      questEvent(s, { type: 'talk', npc: o.npc });
      break;
    case 'treinar':
      questEvent(s, { type: 'train', ground: o.ground ?? 'forca', medal: o.medal });
      break;
    case 'fenda':
      questEvent(s, { type: 'rift', tier: o.tier, won: false });
      expect(s.world.quests[d.id].state).toBe('ativa');
      questEvent(s, { type: 'rift', tier: o.tier, won: true });
      break;
    case 'lore': {
      // Abre páginas pelo caminho normal: totens acesos.
      s.world.totems.push('ruinaNorte', 'ruinaOeste', 'ruinaSul', 'cumeNorte', 'dunasLeste', 'margemOeste');
      loreCheck(s);
      expect(s.extras.lore.length).toBeGreaterThanOrEqual(o.count);
      tick(0, 0);
      break;
    }
    case 'lugarNovo': {
      const l = LUGARES_NOVOS[o.lugar]!;
      tick(l.x, l.z);
      break;
    }
    default:
      throw new Error(`objetivo sem ajuda de teste: ${o.type}`);
  }
  return s.world.quests[d.id].state === 'concluida';
}

/** Começa, cumpre e entrega uma missão. `pick` escolhe a opção da escolha, se houver. */
export function jogarMissao(s: Session, d: QuestDef, pick = 0): TurnInResult {
  prepararInicio(s, d);
  const a = acceptQuest(s, d.id);
  expect(a.ok, `${d.id}: ${a.message}`).toBe(true);
  expect(s.world.quests[d.id].state).toBe('ativa');
  expect(cumprir(s, d), `${d.id}: objetivo`).toBe(true);
  return turnInQuest(s, d.id, turnInOf(d), pick);
}

export const LORE_TOTAL = LORE.length;
