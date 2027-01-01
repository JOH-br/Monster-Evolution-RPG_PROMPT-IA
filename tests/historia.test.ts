import { describe, expect, it } from 'vitest';
import { CENAS, FINAIS, FINAL_IDS, QUEST_FINAL, QUESTS_HISTORIA, type FinalId } from '../src/data/historia';
import { QUEST_MAP } from '../src/data/quests';
import { NPCS } from '../src/data/npcs';
import { acceptQuest, turnInQuest } from '../src/systems/quests';
import { makeSave, parseSave } from '../src/systems/save';
import { startNgPlus } from '../src/systems/endgame';
import {
  campanhaTerminada,
  cenaDoFinal,
  duracaoCena,
  epilogo,
  finalAtual,
  fragmentos,
  iniciarCena,
  misericordia,
  opcoesDisponiveis,
  passoCena,
  poseEm,
  pularCena,
} from '../src/systems/historia';
import type { Session } from '../src/systems/session';
import { cumprir, jogarMissao, novaSessao, prepararInicio } from './v4helpers';

/** Escolhas dos atos 4 e 5: 0/1 por fragmento (vale, geada, oásis) e 0 = poupar / 1 = dissipar o Eco. */
interface Rota {
  vale: 0 | 1;
  geada: 0 | 1;
  oasis: 0 | 1;
  eco: 0 | 1;
  eco2: 0 | 1;
}

const ORDEM = ['c4_silencio', 'c4_circulo', 'c4_vale', 'c4_geada', 'c4_oasis', 'c4_eco', 'c5_chamado', 'c5_eco2', 'c5_aliados', 'c5_vazio'];

/** Joga os atos 4 e 5 até a porta do Coração, com as escolhas da rota. */
function ateOCoracao(rota: Rota, s: Session = novaSessao()): Session {
  s.world.quests.c3_vazio = { id: 'c3_vazio', state: 'entregue', progress: 1 };
  const pick: Record<string, number> = { c4_vale: rota.vale, c4_geada: rota.geada, c4_oasis: rota.oasis, c4_eco: rota.eco, c5_eco2: rota.eco2 };
  for (const id of ORDEM) {
    const r = jogarMissao(s, QUEST_MAP.get(id)!, pick[id] ?? 0);
    expect(r.ok, `${id}: ${r.message}`).toBe(true);
  }
  const d = QUEST_MAP.get(QUEST_FINAL)!;
  prepararInicio(s, d);
  expect(acceptQuest(s, d.id).ok).toBe(true);
  expect(cumprir(s, d)).toBe(true);
  return s;
}

const indiceDoFinal = (f: FinalId): number => QUEST_MAP.get(QUEST_FINAL)!.choice!.options.findIndex((o) => o.final === f);

function escolherFinal(s: Session, f: FinalId) {
  return turnInQuest(s, QUEST_FINAL, 'guia', indiceDoFinal(f));
}

const ROTAS: Record<FinalId, Rota> = {
  circulo: { vale: 1, geada: 1, oasis: 0, eco: 1, eco2: 1 },
  eco: { vale: 0, geada: 1, oasis: 0, eco: 0, eco2: 0 },
  liberdade: { vale: 0, geada: 0, oasis: 1, eco: 1, eco2: 0 },
  vigilia: { vale: 1, geada: 0, oasis: 1, eco: 0, eco2: 1 },
};

describe('fase 37: atos 4 e 5', () => {
  it('11 missões de campanha, nos atos 4 e 5, em cadeia', () => {
    expect(QUESTS_HISTORIA).toHaveLength(11);
    expect(new Set(QUESTS_HISTORIA.map((q) => q.act))).toEqual(new Set([4, 5]));
    expect(QUEST_MAP.get('c4_silencio')!.requires).toEqual(['c3_vazio']);
  });

  it('a missão final oferece os quatro finais, e só "a vigília" não tem condição', () => {
    const opts = QUEST_MAP.get(QUEST_FINAL)!.choice!.options;
    expect(new Set(opts.map((o) => o.final))).toEqual(new Set(FINAL_IDS));
    expect(opts.filter((o) => !o.cond).map((o) => o.final)).toEqual(['vigilia']);
  });
});

describe('fase 37: cada final é alcançável', () => {
  for (const f of FINAL_IDS) {
    it(`${FINAIS[f].nome}`, () => {
      const s = ateOCoracao(ROTAS[f]);
      const aberta = opcoesDisponiveis(s, QUEST_MAP.get(QUEST_FINAL)!).find((o) => o.option.final === f)!;
      expect(aberta.aberta).toBe(true);
      const r = escolherFinal(s, f);
      expect(r.ok, r.message).toBe(true);
      expect(finalAtual(s)).toBe(f);
      expect(campanhaTerminada(s)).toBe(true);
      expect(s.extras.historia.vistos).toEqual([f]);
      expect(cenaDoFinal(s)?.id).toBe(FINAIS[f].cena);
      expect(epilogo(s)).toHaveLength(5);
    });
  }

  it('uma opção fechada é recusada na entrega, e a missão continua aberta', () => {
    const s = ateOCoracao({ vale: 0, geada: 0, oasis: 0, eco: 1, eco2: 1 });
    expect(fragmentos(s)).toBe(0);
    expect(misericordia(s)).toBe(0);
    const opts = opcoesDisponiveis(s, QUEST_MAP.get(QUEST_FINAL)!);
    expect(opts.filter((o) => o.aberta).map((o) => o.option.final)).toEqual(['liberdade', 'vigilia']);
    expect(opts.find((o) => o.option.final === 'circulo')!.motivo).toMatch(/fragmentos/);
    const r = escolherFinal(s, 'circulo');
    expect(r.ok).toBe(false);
    expect(s.world.quests[QUEST_FINAL].state).toBe('concluida');
    expect(finalAtual(s)).toBeNull();
    expect(escolherFinal(s, 'eco').ok).toBe(false);
    expect(escolherFinal(s, 'liberdade').ok).toBe(true);
  });

  it('o epílogo muda com as escolhas (aldeias e Eco)', () => {
    const a = ateOCoracao(ROTAS.circulo);
    escolherFinal(a, 'circulo');
    const b = ateOCoracao(ROTAS.eco);
    escolherFinal(b, 'vigilia');
    const ea = epilogo(a);
    const eb = epilogo(b);
    expect(ea[1]).not.toBe(eb[1]); // Vale: foi × ficou
    expect(ea[4]).not.toBe(eb[4]); // Eco: dissipado × poupado
  });
});

describe('fase 37: as escolhas e o final ficam no save', () => {
  it('ida e volta pelo save: escolhas, contagens e final', () => {
    const s = ateOCoracao(ROTAS.eco);
    escolherFinal(s, 'eco');
    const back = parseSave(JSON.stringify(makeSave(s, { x: 0, z: 0, facing: 0 }, 9)))!.session;
    expect(back.world.choices).toEqual(s.world.choices);
    expect(fragmentos(back)).toBe(1);
    expect(misericordia(back)).toBe(2);
    expect(finalAtual(back)).toBe('eco');
    expect(back.extras.historia.vistos).toEqual(['eco']);
  });

  it('um save a meio caminho guarda as escolhas já feitas e abre as mesmas opções', () => {
    const s = ateOCoracao(ROTAS.liberdade);
    const back = parseSave(JSON.stringify(makeSave(s, { x: 0, z: 0, facing: 0 }, 9)))!.session;
    const abertas = (x: Session) => opcoesDisponiveis(x, QUEST_MAP.get(QUEST_FINAL)!).map((o) => o.aberta);
    expect(abertas(back)).toEqual(abertas(s));
    expect(turnInQuest(back, QUEST_FINAL, 'guia', indiceDoFinal('liberdade')).ok).toBe(true);
  });

  it('no NG+ a campanha recomeça, o final da volta anterior não vale e os vistos ficam', () => {
    const s = ateOCoracao(ROTAS.circulo);
    escolherFinal(s, 'circulo');
    startNgPlus(s);
    expect(finalAtual(s)).toBeNull();
    expect(s.extras.historia.vistos).toEqual(['circulo']);
    ateOCoracao(ROTAS.vigilia, s);
    escolherFinal(s, 'vigilia');
    expect(finalAtual(s)).toBe('vigilia');
    expect(s.extras.historia.vistos).toEqual(['circulo', 'vigilia']);
  });
});

describe('fase 37: cenas de câmera', () => {
  it('todas têm tomadas com duração, falas de quem existe e terminam', () => {
    for (const c of Object.values(CENAS)) {
      expect(c.tomadas.length, c.id).toBeGreaterThan(0);
      expect(duracaoCena(c)).toBeGreaterThan(2);
      expect(duracaoCena(c)).toBeLessThan(20);
      for (const t of c.tomadas) {
        expect(t.dur).toBeGreaterThan(0);
        if (t.fala) expect(t.fala.quem === 'eco' || t.fala.quem === 'narrador' || t.fala.quem in NPCS, `${c.id}: ${t.fala.quem}`).toBe(true);
        if (t.fala) expect(t.fala.texto.length).toBeLessThanOrEqual(120);
      }
    }
    for (const f of FINAL_IDS) expect(CENAS[FINAIS[f].cena]).toBeTruthy();
  });

  it('a câmera anda sem saltos e a cena termina; pular vai para o fim', () => {
    for (const c of Object.values(CENAS)) {
      const run = iniciarCena(c, [0, 10, 0], [0, 0, 0]);
      let prev = poseEm(run, 0).cam;
      let maxPasso = 0;
      let pose = poseEm(run, 0);
      for (let i = 0; i < 2000 && !pose.fim; i++) {
        pose = passoCena(run, 1 / 60);
        maxPasso = Math.max(maxPasso, Math.hypot(pose.cam[0] - prev[0], pose.cam[1] - prev[1], pose.cam[2] - prev[2]));
        prev = pose.cam;
      }
      expect(pose.fim, c.id).toBe(true);
      // Nenhum quadro pula mais que 12 m (as cenas viajam centenas de metros em segundos, mas sem cortes).
      expect(maxPasso, c.id).toBeLessThan(12);
      const p = pularCena(iniciarCena(c, [0, 0, 0], [0, 0, 0]));
      expect(p.fim).toBe(true);
      const ult = c.tomadas[c.tomadas.length - 1];
      expect(p.cam).toEqual(ult.cam);
    }
  });
});

describe('fase 37: a campanha não depende de afinidade', () => {
  it('o c4_circulo ensina a torta de mel que o c4_vale pede (sem precisar dos corações da Tita)', () => {
    const s = novaSessao();
    s.world.quests.c3_vazio = { id: 'c3_vazio', state: 'entregue', progress: 1 };
    expect(s.extras.receitas).not.toContain('tortaMel');
    for (const id of ['c4_silencio', 'c4_circulo']) expect(jogarMissao(s, QUEST_MAP.get(id)!, 0).ok).toBe(true);
    expect(s.extras.receitas).toContain('tortaMel');
    expect(s.extras.afinidade.colmeia?.pontos ?? 0).toBe(0);
    expect(jogarMissao(s, QUEST_MAP.get('c4_vale')!, 0).ok).toBe(true);
  });
});
