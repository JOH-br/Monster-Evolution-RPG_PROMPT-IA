import { describe, expect, it } from 'vitest';
import { DEFAULT_WORLD, WorldField } from '../src/world/worldField';
import { QUESTS_HISTORIA } from '../src/data/historia';
import { LUGAR_NOVO_IDS, LUGARES_NOVOS, QUESTS_V4 } from '../src/data/missoesV4';
import { QUESTS_PESSOAIS, MORADOR_IDS } from '../src/data/moradores';
import { QUEST_MAP, type QuestDef } from '../src/data/quests';
import { CENAS } from '../src/data/historia';
import { NPCS } from '../src/data/npcs';
import { acceptQuest, offersFrom, questBlock, questTarget } from '../src/systems/quests';
import { comLugar, jogarMissao, novaSessao, prepararInicio } from './v4helpers';

const NOVAS: QuestDef[] = [...QUESTS_HISTORIA, ...QUESTS_PESSOAIS, ...QUESTS_V4];
/** Opção aberta para a entrega (a última opção da final está sempre aberta). */
const pickDe = (d: QuestDef): number => (d.choice ? d.choice.options.findIndex((o) => !o.cond) : 0);

describe('fase 37: missões novas', () => {
  it('são cerca de 30 (33), com ids únicos e presentes no mapa de missões', () => {
    expect(NOVAS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(NOVAS.map((q) => q.id)).size).toBe(NOVAS.length);
    for (const q of NOVAS) expect(QUEST_MAP.get(q.id)).toBe(q);
  });

  it('um pedido pessoal por morador, aberto com 2 corações', () => {
    expect(new Set(QUESTS_PESSOAIS.map((q) => q.giver))).toEqual(new Set(MORADOR_IDS));
    for (const q of QUESTS_PESSOAIS) expect(q.minAfinidade).toBe(2);
  });

  it('nenhuma missão nova é "buscar itens": nenhuma usa entregar ou coletar', () => {
    for (const q of NOVAS) expect(['entregar', 'coletar'], q.id).not.toContain(q.objective.type);
  });

  it('textos em português, curtos e não vazios; cenas citadas existem', () => {
    for (const q of NOVAS) {
      for (const t of [q.title, q.summary, q.intro, q.done]) {
        expect(t.trim().length, q.id).toBeGreaterThan(3);
        expect(t.length, `${q.id}: ${t}`).toBeLessThanOrEqual(220);
        expect(t).not.toMatch(/https?:|@/);
      }
      for (const c of [q.cena?.inicio, q.cena?.fim]) if (c) expect(CENAS[c], `${q.id}: cena ${c}`).toBeTruthy();
      for (const o of q.choice?.options ?? []) expect(o.reply.length).toBeLessThanOrEqual(220);
    }
  });

  it('as de biomas novos (6) esperam o lugar existir', () => {
    const lugares = QUESTS_V4.filter((q) => q.objective.type === 'lugarNovo');
    expect(lugares).toHaveLength(6);
    expect(new Set(lugares.map((q) => (q.objective as { lugar: string }).lugar))).toEqual(new Set(LUGAR_NOVO_IDS));
    const guardados = { ...LUGARES_NOVOS };
    for (const id of LUGAR_NOVO_IDS) LUGARES_NOVOS[id] = null;
    try {
      const s = novaSessao();
      for (const q of lugares) {
        prepararInicio(s, q);
        expect(questBlock(s, q)).toMatch(/Lugar/);
        expect(acceptQuest(s, q.id).ok).toBe(false);
        // Aponta para o entregador enquanto o lugar não existe (a bússola nunca fica sem destino).
        s.world.quests[q.id] = { id: q.id, state: 'ativa', progress: 0 };
        expect(questTarget(s, q.id)).not.toBeNull();
        delete s.world.quests[q.id];
      }
    } finally {
      Object.assign(LUGARES_NOVOS, guardados);
    }
  });

  it('os lugares novos vêm do mapa da fase 31 e ficam no bioma certo', () => {
    const world = new WorldField(DEFAULT_WORLD);
    const bioma: Record<string, string> = { pantanoLuzes: 'pantano', pantanoRa: 'pantano', planaltoVento: 'planalto', planaltoPipas: 'planalto' };
    for (const id of LUGAR_NOVO_IDS) {
      const l = LUGARES_NOVOS[id];
      expect(l, id).not.toBeNull();
      expect(Math.abs(l!.x) < DEFAULT_WORLD.size / 2 && Math.abs(l!.z) < DEFAULT_WORLD.size / 2, id).toBe(true);
      if (bioma[id]) expect(world.biomaAt(l!.x, l!.z), id).toBe(bioma[id]);
    }
  });

  it('pedido pessoal sem os corações fica como dica (não pode aceitar)', () => {
    const s = novaSessao();
    const d = QUEST_MAP.get('p_fivela')!;
    for (const r of d.requires ?? []) s.world.quests[r] = { id: r, state: 'entregue', progress: 1 };
    expect(questBlock(s, d)).toMatch(/corações/);
    expect(acceptQuest(s, d.id).ok).toBe(false);
    expect(offersFrom(s, 'mercador').find((o) => o.def.id === 'p_fivela')?.block).toMatch(/corações/);
    s.extras.afinidade.mercador = { pontos: 40, conversa: -1, presente: -1, ultimos: [], marcos: [] };
    expect(questBlock(s, d)).toBeNull();
  });
});

describe('fase 37: cada missão nova começa e é entregue', () => {
  for (const d of NOVAS) {
    it(`${d.id}: ${d.title}`, () => {
      const desfazer = d.objective.type === 'lugarNovo' ? comLugar(d.objective.lugar) : () => {};
      try {
        const s = novaSessao();
        const wallet = s.wallet;
        const r = jogarMissao(s, d, pickDe(d));
        expect(r.ok, `${d.id}: ${r.message}`).toBe(true);
        expect(s.world.quests[d.id].state).toBe('entregue');
        expect(s.wallet).toBeGreaterThanOrEqual(wallet + d.rewards.brilhos);
        for (const [npc, n] of Object.entries(d.rewards.afinidade ?? {}))
          expect(s.extras.afinidade[npc as keyof typeof NPCS]!.pontos, npc).toBeGreaterThanOrEqual(Math.min(100, n!));
        if (d.rewards.receita) expect(s.extras.receitas).toContain(d.rewards.receita);
        if (d.choice) expect(s.world.choices[d.id]).toBe(pickDe(d));
      } finally {
        desfazer();
      }
    });
  }
});
