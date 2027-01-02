import { LINEAGES } from '../data/lineages';
import { bodyStage, speciesOf } from '../systems/monster';
import { effectiveAffinity } from '../systems/session';
import { pruneSkills } from '../systems/skills';
import { applyArchetype, applyMerge, offersFor, type MergePlan } from '../systems/merge';
import { type PartSlot } from '../data/body';
import { Hero } from '../hero';
import { STAGE_SCALE, EVOLVE_REVEAL } from './comum';
import type { Game } from '../game';

import { t as tr, fmtLista } from '../i18n';
/** Mesclagem e evolução: cena, ofertas de mutação, escala por estágio. Parte da classe Game: os métodos rodam com `this` = o jogo (veja docs/planos/fase-35.md). */
export class EvolucaoPart {
  /** Bigger body for later stages; the camera looks a bit higher. */
  applyStageScale(this: Game, h: Hero): void {
    const stage = h.session ? bodyStage(h.session.monster) : 1;
    h.stageScale = STAGE_SCALE[stage - 1];
    h.model.root.scale.setScalar(h.stageScale);
    h.rig.targetHeight = 1.3 * h.stageScale;
    // Pull the camera back for bigger forms (zoom limits grow too).
    h.rig.minDistance = 3.5 * h.stageScale;
    h.rig.maxDistance = 14 + 4 * (h.stageScale - 1);
    h.rig.distance = Math.max(h.rig.distance, 7.5 * h.stageScale * 0.85);
  }

  startEvolution(this: Game, h: Hero, plan: MergePlan): void {
    const m = h.requireSession().monster;
    h.resting = false;
    this.evo = { t: 0, plan, revealed: false, done: false, pulse: 0, hero: h, probe: null, slot: null, offers: [] };
    this.openMenuScreen(this.evolutionScreen, () => this.evolutionScreen.begin(m.name));
    this.audio.evolve();
  }

  updateEvolution(this: Game, dt: number): void {
    const e = this.evo;
    if (!e) return;
    const h = e.hero;
    const s = h.session;
    if (!s) return;
    e.t += dt;
    if (!this.settings.access.reduceMotion) h.rig.rotate(dt * 0.9, 0);
    if (e.revealed) return;
    e.pulse -= dt;
    if (e.pulse <= 0) {
      e.pulse = 0.55;
      h.model.celebrate();
      const p = h.body;
      this.combat.effects.particles.emit({
        x: p.x,
        y: p.y,
        z: p.z,
        color: this.elementColor(h),
        count: 26,
        speed: 1.8 + e.t,
        shape: 'espiral',
        radius: 1.3 * h.stageScale,
        life: [1, 1.6],
        size: [0.14, 0.3],
      });
    }
    const wobble = 1 + Math.sin(e.t * 14) * 0.06 * Math.min(1, e.t);
    h.model.root.scale.setScalar(h.stageScale * wobble);
    if (e.t >= EVOLVE_REVEAL) {
      e.revealed = true;
      h.model.root.scale.setScalar(h.stageScale);
      const probe = structuredClone(s.monster);
      applyArchetype(probe, e.plan);
      e.probe = probe;
      this.showOffers(null);
    }
  }

  /** The offers of the merge in progress, for the suggested mix (null) or one slot. */
  showOffers(this: Game, slot: PartSlot | null): void {
    const e = this.evo;
    if (!e?.probe || e.done) return;
    const m = e.hero.requireSession().monster;
    e.slot = slot;
    e.offers = offersFor(e.probe, slot ?? undefined);
    const sp = e.plan.species;
    const becomes = sp ? speciesOf(e.probe).name : null;
    this.evolutionScreen.choose({
      name: m.name,
      index: e.plan.index,
      level: e.plan.level,
      becomes,
      lineageChange: sp && sp.lineage !== m.lineage ? tr('jogo.evolucao.showOffers.muda_linhagem', { nome: LINEAGES[sp.lineage].name }) : null,
      reasons: sp?.reasons ?? [],
      monster: e.probe,
      slot,
      offers: e.offers,
      onSlot: (next) => {
        this.audio.click();
        this.showOffers(next);
      },
      onPick: (i) => this.pickMutation(i),
    });
  }

  pickMutation(this: Game, i: number): void {
    const e = this.evo;
    if (!e?.revealed || e.done) return;
    const offer = e.offers[i];
    if (!offer) return;
    const h = e.hero;
    const s = h.requireSession();
    const evolution = applyArchetype(s.monster, e.plan);
    if (evolution && !s.codex.includes(evolution.to.id)) s.codex.push(evolution.to.id);
    const result = applyMerge(s.monster, e.plan, offer, evolution);
    e.done = true;
    // A replaced part may close a skill branch: its points come back.
    const pruned = pruneSkills(s.monster, effectiveAffinity(s));
    if (pruned.refund > 0) this.toast(tr('jogo.evolucao.pickMutation.ramo_fechou_ponto_s', { lista: fmtLista(pruned.closed), n: pruned.refund }), 'info');
    h.model.setGenome(this.heroGenome(h, s.monster));
    this.applyStageScale(h);
    h.model.celebrate();
    this.audio.defeat();
    // The transformation: a flash, a shock ring and a burst of sparks in the new colour.
    const p = h.body;
    const c = this.elementColor(h);
    const fx = this.combat.effects;
    fx.burst(p.x, p.y + 1, p.z, 0xffffff, 2.6);
    fx.ring(p.x, p.y, p.z, 5, c, 0.8);
    fx.particles.emit({ x: p.x, y: p.y + 1, z: p.z, color: c, count: 90, speed: 7, gravity: 3, drag: 1.2, life: [0.8, 1.4], size: [0.16, 0.34] });
    fx.particles.emit({ x: p.x, y: p.y + 1, z: p.z, color: 0xffffff, count: 30, speed: 4, life: [0.5, 0.9], size: [0.2, 0.3] });
    h.shake = Math.max(h.shake, 0.5);
    this.evolutionScreen.reveal(result, s.monster.name, offer.reasons);
    this.refreshSpells(h);
    this.saveNow();
  }

  finishEvolution(this: Game): void {
    if (!this.evo?.done) return;
    const name = this.evo.hero.requireSession().monster.name;
    this.evo = null;
    this.closeMenu();
    this.toast(tr('jogo.evolucao.finishEvolution.esta_mais_forte_veja', { name, keyText: this.keyText('arvore') }), 'good');
  }
}
