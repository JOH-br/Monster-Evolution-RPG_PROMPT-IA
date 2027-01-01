import { describe, expect, it } from 'vitest';
import { QUEST_MAP } from '../src/data/quests';
import { ESTILO_INFO, VILLAGE_BUILDS } from '../src/data/villageLife';
import { addItem } from '../src/systems/inventory';
import { hatch } from '../src/systems/monster';
import { acceptQuest, emptyWorldLog, obraEstilo, offersFrom, questBlock, questDef, turnInQuest } from '../src/systems/quests';
import { makeSave, parseSave } from '../src/systems/save';
import { createSession, type Session } from '../src/systems/session';
import { startNgPlus } from '../src/systems/endgame';

const fresh = (): Session => createSession(hatch('rubro', 8, 'bipede'));

/** Marks the vale chain up to the festa as delivered, and gives the festa its materials. */
function readyFesta(s: Session): void {
  for (const id of ['v_abelhas', 'v_flores', 'v_defesa', 'v_celeiro', 'v_moinho']) s.world.quests[id] = { id, state: 'entregue', progress: 1 };
  s.world.rep.vale = 40;
  s.world.builds.vale = ['celeiro', 'moinho'];
  s.world.quests.v_festa = { id: 'v_festa', state: 'concluida', progress: 1 };
  addItem(s.inventory, 'frutaDoce', 10);
  s.world.tracked = null;
}

describe('quest branches and persistent choices (phase 32)', () => {
  it('the two branches of the festa are closed until the festa choice is made', () => {
    const s = fresh();
    readyFesta(s);
    expect(questBlock(s, questDef('v_lanternas')!)).toBe('Depende de outra escolha.');
    expect(questBlock(s, questDef('v_fogueira')!)).toBe('Depende de outra escolha.');
    // Hidden from the giver's list while closed.
    expect(offersFrom(s, 'moleiro').map((o) => o.def.id)).not.toContain('v_lanternas');
  });

  it('choosing the lanterns opens only the lanterns branch, and the choice sets the festa style and a reputation change', () => {
    const s = fresh();
    readyFesta(s);
    const r = turnInQuest(s, 'v_festa', 'trigal', 0);
    expect(r.ok).toBe(true);
    expect(s.world.choices.v_festa).toBe(0);
    expect(obraEstilo(s.world, 'vale', 'festa')).toBe('lanternas');
    expect(s.world.rep.oasis).toBe(3);
    expect(r.notes?.join(' ')).toContain('Festa em estilo Lanternas');
    expect(questBlock(s, questDef('v_lanternas')!)).toBeNull();
    expect(questBlock(s, questDef('v_fogueira')!)).toBe('Depende de outra escolha.');
    expect(acceptQuest(s, 'v_lanternas').ok).toBe(true);
  });

  it('choosing the bonfire opens the other branch and sets the other style', () => {
    const s = fresh();
    readyFesta(s);
    turnInQuest(s, 'v_festa', 'trigal', 1);
    expect(obraEstilo(s.world, 'vale', 'festa')).toBe('fogueira');
    expect(s.world.rep.geada).toBe(3);
    expect(questBlock(s, questDef('v_lanternas')!)).toBe('Depende de outra escolha.');
    expect(questBlock(s, questDef('v_fogueira')!)).toBeNull();
  });

  it('a branch quest pays its rewards and is delivered like any other', () => {
    const s = fresh();
    readyFesta(s);
    turnInQuest(s, 'v_festa', 'trigal', 1);
    acceptQuest(s, 'v_fogueira');
    addItem(s.inventory, 'couro', 4);
    s.world.quests.v_fogueira.state = 'concluida';
    const before = s.world.rep.vale;
    const r = turnInQuest(s, 'v_fogueira', 'trigal');
    expect(r.ok).toBe(true);
    expect(s.world.rep.vale).toBe(before + 4);
    expect(s.world.quests.v_fogueira.state).toBe('entregue');
  });

  it('every choice option that sets a style names a real build of its village', () => {
    for (const q of QUEST_MAP.values()) {
      for (const o of q.choice?.options ?? []) {
        if (!o.obra) continue;
        expect(VILLAGE_BUILDS[o.obra.village], q.id).toContain(o.obra.build);
        expect(ESTILO_INFO[o.obra.estilo], q.id).toBeTruthy();
      }
    }
  });

  it('the choices, styles and branches survive a save round trip', () => {
    const s = fresh();
    readyFesta(s);
    turnInQuest(s, 'v_festa', 'trigal', 0);
    const back = parseSave(JSON.stringify(makeSave(s, { x: 0, z: 0, facing: 0 }, 1)))!.session.world;
    expect(back.estilos).toEqual({ 'vale:festa': 'lanternas' });
    expect(back.choices.v_festa).toBe(0);
  });

  it('old saves get no styles, and a broken or unknown style is dropped', () => {
    const s = fresh();
    const raw = JSON.parse(JSON.stringify(makeSave(s, { x: 0, z: 0, facing: 0 }, 1)));
    delete raw.session.world.estilos;
    expect(parseSave(JSON.stringify(raw))!.session.world.estilos).toEqual({});
    raw.session.world.estilos = { 'vale:festa': 'fogueira', 'vale:celeiro': 'inventado', 'ceu:festa': 'lanternas', 'oasis:festa': 42 };
    // The build must be one of its village's builds, and the style must be a known one: only the first survives.
    expect(parseSave(JSON.stringify(raw))!.session.world.estilos).toEqual({ 'vale:festa': 'fogueira' });
  });

  it('New Game+ keeps the obras and their styles (the choices start over)', () => {
    const s = fresh();
    readyFesta(s);
    turnInQuest(s, 'v_festa', 'trigal', 0);
    startNgPlus(s);
    expect(s.world.estilos).toEqual({ 'vale:festa': 'lanternas' });
    expect(s.world.choices).toEqual({});
    expect(emptyWorldLog().estilos).toEqual({});
  });
});
