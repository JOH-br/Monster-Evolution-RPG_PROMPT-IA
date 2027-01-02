import { wrapAngle } from '../core/math';
import { biomaPai } from '../world/regioes';
import { DIFFICULTY_MODS } from '../core/settings';
import { ELEMENTS, STAT_LABEL, type StatId } from '../data/elements';
import { ITEMS, RUNE_FAMILIES, runeId } from '../data/items';
import { type ActionId } from '../input/bindings';
import { addItem } from '../systems/inventory';
import { maxHpFor, speciesOf } from '../systems/monster';
import { baseMods } from '../systems/body';
import { effectiveAffinity, effectiveStats, type Session, gearOf } from '../systems/session';
import { el } from '../ui/dom';
import { INVESTIDA, type SpellDef } from '../data/spells';
import { type WildSpeciesId } from '../data/wild';
import { BOSSES, CREATURES, ELITE_REWARD, isWildSpecies, THORNS } from '../data/bosses';
import { bossSkillMult, noteBossSkill } from '../systems/boss';
import { isDown, lootShare, pairComboMult, type CoopTarget } from '../systems/coop';
import {
  castBlock,
  critChance,
  elementMultiplier,
  growAffinity,
  meleePower,
  rollHit,
  rollRewards,
  spellPower,
  train,
  TRAINING,
  emitirCombate,
  ouvirCombate,
} from '../systems/combat';
import { visualDeHabilidade } from '../data/vfx';
import type { PontoFx } from '../render/fx/motor';
import { applyEffect, hasAffix, type WildState } from '../systems/wild';
import { SPREAD_RADIUS } from '../systems/status';
import { sizeOf } from '../combatScene';
import type { DefesaGolpe } from '../systems/eventosCombate';
import { ensureEquipped, equippedActives, skillMods } from '../systems/skills';
import { alcancaCorpoACorpo, jogadorAlcancaAlvo } from '../systems/flight';
import { monsterResists, resistMult, wildResists } from '../systems/resistance';
import { GEAR_BAG, GEAR_BASE_IDS, GEAR_BASES, GEAR_DROP, PATTERN_DROP, RARITIES } from '../data/gear';
import { addMods, dropGear, gearName, learnRecipe, patternFor, rollGear } from '../systems/gear';
import { Hero } from '../hero';
import { WEATHER } from '../systems/worldtime';
import { DODGE, LOCK_RANGE } from './comum';
import type { Game } from '../game';

import { t, fmtLista } from '../i18n';
/** Combate: ataques, magias, esquiva, alvo travado, dano, derrota de selvagens e saque. Parte da classe Game: os métodos rodam com `this` = o jogo (veja docs/planos/fase-35.md). */
export class CombatePart {
  /** Elite thorns: a share of a melee hit comes back. */
  thorns(this: Game, h: Hero, dealt: number): void {
    const m = h.monster;
    if (!m || dealt <= 0 || m.hp <= 0 || (this.sandbox && this.cheats.god)) return;
    const back = Math.max(1, Math.round(dealt * THORNS));
    m.hp = Math.max(0, m.hp - back);
    this.overlay.float(t('jogo.combate.thorns.espinhos', { back }), 'float-bad', h.body.x, h.body.y + 2, h.body.z, 0.9);
    if (m.hp <= 0) this.knockOut(h);
  }

  /** Spells known now; the action bar and touch icons follow P1's. */
  /** Action bar actives and skill mods. Cheap: rebuilt only when something that shapes them changed. */
  refreshSpells(this: Game, h: Hero, force = false): void {
    const s = h.session;
    if (!s) return;
    const m = s.monster;
    const aff = effectiveAffinity(s);
    const key = JSON.stringify([m.skills, m.parts, m.level, Object.values(aff).map((v) => Math.round(v)), s.gear.equipped]);
    if (!force && key === h.skillKey && this.actionBarReady) return;
    h.model.setGear(this.gearVisuals(h));
    h.skillKey = key;
    const before = h.spells
      .filter(Boolean)
      .map((x) => x!.id)
      .join();
    ensureEquipped(m, aff);
    const next = equippedActives(m, aff);
    h.mods = addMods(skillMods(m, aff), gearOf(s).mods);
    const after = next
      .filter(Boolean)
      .map((x) => x!.id)
      .join();
    if (before && after !== before) {
      const added = next.filter((x) => x && !before.split(',').includes(x.id)).map((x) => x!.name);
      if (added.length) this.toast(t('jogo.combate.refreshSpells.barra_agora', { lista: fmtLista(added) }), 'good');
    }
    h.spells = next;
    this.applyHpMod(h);
    if (h !== this.p1) return;
    this.actionBarReady = true;
    this.renderActionBar();
    const slotAction: ActionId[] = ['magia1', 'magia2', 'habilidade1', 'habilidade2'];
    next.forEach((sp, i) => {
      const btn = this.touchButtons.get(slotAction[i]);
      if (!btn) return;
      const icon = sp?.icon ?? '·';
      if (btn.textContent !== icon) btn.textContent = icon;
      btn.classList.toggle('empty', !sp);
    });
  }

  /** Max HP with passives and keystones (Vidro Arcano lowers it). */
  applyHpMod(this: Game, h: Hero): void {
    const m = h.monster;
    if (!m) return;
    const want = Math.max(1, Math.round(maxHpFor(m.stats, m.level) * (1 + (h.mods?.maxHp ?? 0))));
    if (want === m.maxHp) return;
    if (want > m.maxHp) m.hp += want - m.maxHp;
    m.maxHp = want;
    m.hp = Math.min(m.hp, m.maxHp);
  }

  toggleRest(this: Game, h: Hero): void {
    if (h.resting) {
      h.resting = false;
      this.toast(t('jogo.combate.toggleRest.parou_descansar'), 'info');
      return;
    }
    if (this.combat.threatNear(h.body.x, h.body.z, 18)) {
      this.toast(t('jogo.combate.toggleRest.nao_descansar_monstro_por'), 'warn');
      this.audio.denied();
      return;
    }
    h.resting = true;
    if (h === this.p1) this.count('descansos');
    this.toast(t('jogo.combate.toggleRest.descansando_cura_3x_mais'), 'info');
  }

  trainStat(this: Game, h: Hero, stat: StatId, amount: number): void {
    const m = h.monster;
    if (!m) return;
    const ups = train(m, stat, amount);
    if (ups) this.toast(t('jogo.combate.trainStat.treino', { valor: STAT_LABEL[stat], ups }), 'good');
  }

  /** Turns the monster toward a point (attacks aim where they hit). */
  faceTo(this: Game, h: Hero, x: number, z: number): void {
    const p = h.body;
    p.facing = Math.atan2(x - p.x, z - p.z);
  }

  melee(this: Game, h: Hero): void {
    const s = h.session;
    if (!s || (s.cooldowns.investida ?? 0) > 0) return;
    h.resting = false;
    s.cooldowns.investida = INVESTIDA.cooldown;
    const p = h.body;
    // Auto-turn toward the nearest wild in reach, so it works without precise aiming.
    // Cauda bodies whip from further away.
    const range = INVESTIDA.range + baseMods(s.monster.base).reach;
    const near = this.lockTarget(h, range + 1) ?? this.combat.inCone(p.x, p.z, p.facing, range, Math.PI)[0];
    if (near) this.faceTo(h, near.x, near.z);
    h.model.attack();
    this.audio.swing();
    const stats = effectiveStats(s);
    const mods = h.mods;
    // Voo (fase 30): a mais de 3 m do chão o golpe não alcança ninguém lá embaixo e sai no ar.
    const targets = jogadorAlcancaAlvo(p.flight.estado, p.altitude) ? this.combat.inCone(p.x, p.z, p.facing, range, INVESTIDA.arc) : [];
    for (const w of targets) {
      const hit = rollHit(
        meleePower(stats, s.monster.level) * (1 + (mods?.melee ?? 0)) * this.danoNoAr(h) * this.multDanoConteudo(h, 'corpo'),
        w.defense,
        this.bossAdapt(w, 'investida'),
        critChance(stats) + (mods?.crit ?? 0),
        this.hitRng,
      );
      this.combat.hit(w, hit, { fromX: p.x, fromZ: p.z, knock: 3 }, h.index);
      this.lifesteal(h, hit.amount);
      if (hasAffix(w, 'espinhoso')) this.thorns(h, hit.amount);
      this.trainStat(h, 'forca', TRAINING.meleeHit);
    }
    if (!targets.length) {
      const foe = this.duelFoe(h, range + 0.8);
      if (foe) {
        this.faceTo(h, foe.x, foe.z);
        const hit = rollHit(
          meleePower(stats, s.monster.level) * (1 + (mods?.melee ?? 0)),
          this.duelDefense(foe.index),
          1,
          critChance(stats) + (mods?.crit ?? 0),
          this.hitRng,
        );
        this.duelDamage(foe.index, hit.amount);
      }
    }
    this.training?.onAction(h, 'atacar');
  }

  /**
   * Damage of an active on a wild: Força or Mente by the skill, element chart, passives,
   * and elemental combos (read before the hit lands, so the hit itself can trigger one).
   */
  spellHit(this: Game, h: Hero, spell: SpellDef, w: WildState): ReturnType<typeof rollHit> {
    const s = h.requireSession();
    const stats = effectiveStats(s);
    const mods = h.mods;
    const level = s.monster.level;
    const physical = spell.uses === 'forca';
    const base =
      (physical ? meleePower(stats, level) * (1 + (mods?.melee ?? 0)) * this.danoNoAr(h) : spellPower(stats, level) * (1 + (mods?.spell ?? 0))) *
      this.multDanoConteudo(h, physical ? 'corpo' : 'magia');
    const elBonus = spell.element ? (mods?.element[spell.element] ?? 0) : 0;
    const sky = spell.element ? (WEATHER[this.weather].element[spell.element] ?? 0) : 0;
    let mult = elementMultiplier(spell.element, CREATURES[w.species].element) * (1 + elBonus) * (1 + sky);
    // Phase 32: the wild's numeric resistance to the element (species base; no affinity on wilds).
    if (spell.element) mult *= resistMult(wildResists(w.species)[spell.element]);
    mult *= this.bossAdapt(w, spell.id);
    // Fase 32: primeiro a reação por marca elemental; sem reação, vale a combinação antiga por estado.
    const rc = this.reacaoNoGolpeC2(h, spell, w, base * spell.power);
    mult *= rc.mult;
    const combo = rc.combo;
    if (combo) {
      // Co-op: a status put on by a partner and finished by this player hits harder.
      const pair = pairComboMult(this.combat.statusOwner(w.id), h.index);
      mult *= combo.mult * pair;
      const y = this.world.heightAt(w.x, w.z) + 2.4 * CREATURES[w.species].size;
      this.overlay.float(pair > 1 ? t('jogo.combate.spellHit.dupla', { nome: combo.name }) : `${combo.name}!`, 'float-combo', w.x, y, w.z, 1.1);
      if (combo.effect) applyEffect(w, combo.effect, base * spell.power);
      if (combo.spread) {
        for (const o of this.combat.inRadius(w.x, w.z, SPREAD_RADIUS))
          if (o !== w) applyEffect(o, combo.spread, base * spell.power * (1 + (mods?.statusPower ?? 0)));
      }
    }
    const hit = rollHit(base * spell.power, w.defense, mult, critChance(stats) + (mods?.crit ?? 0), this.hitRng);
    this.lifesteal(h, hit.amount);
    return hit;
  }

  /** Luta de chefe: o chefe aprende a habilidade repetida seguida (ADAPT). Devolve o fator de dano. */
  bossAdapt(this: Game, w: WildState, key: string): number {
    const f = this.fight;
    if (!f || f.wildId !== w.id) return 1;
    if (noteBossSkill(f, key)) this.toast(t('jogo.combate.bossAdapt.acostumou_mesmo_golpe_troque', { nome: BOSSES[f.boss].name }), 'warn');
    return bossSkillMult(f, key);
  }

  lifesteal(this: Game, h: Hero, dealt: number): void {
    const ls = h.mods?.lifesteal ?? 0;
    if (ls > 0 && dealt > 0) this.heal(h, dealt * ls);
  }

  /** Effect power of a skill (status passives make burns and poisons hit harder). */
  effectPower(this: Game, h: Hero, spell: SpellDef): number {
    return spell.power * 20 * (1 + (h.mods?.statusPower ?? 0));
  }

  /**
   * A animação e os efeitos escutam os eventos de combate (fase 28). Quem decide dano é o fluxo de sempre;
   * aqui só se toca o clipe do ramo e se agenda o efeito de impacto para o quadro 'impacto' do clipe.
   */
  ligarAnimacaoDeCombate(this: Game): void {
    // Fase 28 + 27: a habilidade em curso de cada herói; os quadros do clipe chegam por `ouvirClipes`
    // (o som escuta o mesmo clipe ao mesmo tempo; ninguém sobrescreve o `onClipEvent` de ninguém).
    const emCurso = new Map<Hero, SpellDef>();
    const ouvindo = new WeakSet<object>();
    const ouvir = (h: Hero): void => {
      if (ouvindo.has(h.model)) return;
      ouvindo.add(h.model);
      const ancora = (out: PontoFx): boolean => {
        out.x = h.body.x;
        out.y = h.body.y;
        out.z = h.body.z;
        out.altura = 1.4 * h.stageScale;
        return h.model.root.visible;
      };
      h.model.ouvirClipes((nome, ev) => {
        const spell = emCurso.get(h);
        if (!spell) return;
        const v = visualDeHabilidade(spell);
        if (nome !== v.clipe) return;
        if (ev.nome !== 'preparo' && ev.nome !== 'impacto') return;
        // Golpe e investida acertam na frente do monstro; o rastro da investida segue o corpo.
        const frente = v.categoria === 'golpe' || v.categoria === 'investida' ? 1.1 * h.stageScale : 0;
        const yaw = h.body.facing;
        const [x, y, z] = [h.body.x + Math.sin(yaw) * frente, h.body.y + 0.8, h.body.z + Math.cos(yaw) * frente];
        if (ev.nome === 'preparo') this.combat.skillPrep(spell, x, y, z, yaw, ancora);
        else {
          this.combat.skillImpact(spell, x, y, z, yaw, ancora);
          emCurso.delete(h);
        }
      });
    };
    ouvirCombate((e) => {
      if (e.tipo === 'golpeSofrido') {
        this.heroes.find((x) => x.index === e.alvo)?.model.hurt();
        return;
      }
      const h = this.heroes.find((x) => x.index === e.ator);
      if (!h) return;
      ouvir(h);
      // Preparo e impacto saem dos quadros do clipe (tabela da fase 27), não do momento do comando.
      emCurso.set(h, e.habilidade);
      h.model.cast(e.habilidade);
    });
  }

  /** Uses the active in action slot `index` (0..3). */
  cast(this: Game, h: Hero, index: number): void {
    const s = h.session;
    const spell = h.spells[index];
    if (!s) return;
    if (!spell) {
      this.toast(t('jogo.combate.cast.slot_vazio_aprenda_habilidades', { keyText: this.keyText('habilidades') }), 'info');
      this.audio.denied();
      return;
    }
    const custo = this.custoNoAr(h, spell);
    const block = castBlock(s.energy, s.cooldowns[spell.id] ?? 0, spell, custo);
    if (block) {
      if (block === 'energia') this.toast(t('jogo.combate.cast.sem_energia_descanse_ou', { nome: spell.name, keyText: this.keyText('descansar') }), 'warn');
      this.audio.denied();
      return;
    }
    const p = h.body;
    const y = p.y + 0.8;
    const fx = { effect: spell.effect, power: this.effectPower(h, spell), fromX: p.x, fromZ: p.z, knock: spell.knock };
    const lock = this.lockTarget(h, (spell.range || spell.radius) + 2);
    switch (spell.kind) {
      case 'dreno': {
        const target = lock ?? this.combat.inCone(p.x, p.z, p.facing, spell.range, Math.PI)[0];
        if (!target) {
          this.toast(t('jogo.combate.cast.nenhum_alvo_perto_morder'), 'info');
          this.audio.denied();
          return;
        }
        this.faceTo(h, target.x, target.z);
        const hit = this.spellHit(h, spell, target);
        this.combat.hit(target, hit, fx, h.index);
        this.combat.burst(spell, target.x, y, target.z);
        this.heal(h, hit.amount * (spell.heal ?? 0));
        break;
      }
      case 'projetil': {
        // Soft aim: the lock target, else the nearest wild within 35° of the camera (wider in assist mode), else straight ahead.
        const camYaw = h.rig.yaw + Math.PI;
        const target = lock ?? this.combat.inCone(p.x, p.z, camYaw, spell.range, this.settings.access.assist ? 1.1 : 0.6)[0] ?? this.duelFoe(h, spell.range);
        const yaw = target ? Math.atan2(target.x - p.x, target.z - p.z) : camYaw;
        p.facing = yaw;
        this.combat.launch(spell, p.x + Math.sin(yaw) * 0.8, y, p.z + Math.cos(yaw) * 0.8, yaw, h.index);
        this.training?.onSpell(h, spell, yaw);
        break;
      }
      case 'golpe': {
        const near = lock ?? this.combat.inCone(p.x, p.z, p.facing, spell.range + 1, Math.PI)[0];
        if (near) this.faceTo(h, near.x, near.z);
        const targets = this.combat.inCone(p.x, p.z, p.facing, spell.range + baseMods(s.monster.base).reach, spell.arc ?? 0.9);
        for (let i = 0; i < (spell.hits ?? 1); i++) {
          for (const w of targets) this.combat.hit(w, this.spellHit(h, spell, w), fx, h.index);
        }
        this.combat.burst(spell, p.x + Math.sin(p.facing) * 1.6, y, p.z + Math.cos(p.facing) * 1.6);
        break;
      }
      case 'investida': {
        const yaw = lock ? Math.atan2(lock.x - p.x, lock.z - p.z) : p.facing;
        p.facing = yaw;
        const time = 0.24;
        p.dash(Math.sin(yaw), Math.cos(yaw), spell.range / time, time);
        h.invuln = Math.max(h.invuln, time);
        // Hit along the path: everything in a long, narrow cone (or around the landing spot for Rasante).
        const hitArc = spell.arc ?? 0.8;
        const cx = spell.radius ? p.x + Math.sin(yaw) * spell.range : p.x;
        const cz = spell.radius ? p.z + Math.cos(yaw) * spell.range : p.z;
        const targets = spell.radius ? this.combat.inRadius(cx, cz, spell.radius) : this.combat.inCone(p.x, p.z, yaw, spell.range + 1.5, Math.min(hitArc, 0.6));
        for (const w of targets) this.combat.hit(w, this.spellHit(h, spell, w), { ...fx, fromX: p.x, fromZ: p.z }, h.index);
        if (spell.radius) this.combat.ring(spell, cx, p.y, cz, spell.radius);
        break;
      }
      case 'buff': {
        if (spell.buff === 'casco') h.casco = spell.buffTime ?? 5;
        if (spell.buff === 'aura') {
          h.aura = spell.buffTime ?? 6;
          h.auraPower = spell.power;
          h.auraRadius = spell.radius || 3;
          h.auraTick = 0;
        }
        this.combat.ring(spell, p.x, p.y, p.z, spell.radius || 2);
        this.toast(t('jogo.combate.cast.por_s', { nome: spell.name, n: Math.round(spell.buffTime ?? 5) }), 'good');
        break;
      }
      default: {
        // area / cura
        this.combat.ring(spell, p.x, p.y, p.z, spell.radius);
        for (const w of this.combat.inRadius(p.x, p.z, spell.radius)) this.combat.hit(w, this.spellHit(h, spell, w), fx, h.index);
        if (spell.kind === 'cura') this.heal(h, s.monster.maxHp * (spell.heal ?? 0));
      }
    }
    h.resting = false;
    s.energy -= custo;
    s.cooldowns[spell.id] = spell.cooldown;
    if (spell.element) growAffinity(s.monster, spell.element);
    this.trainStat(h, spell.uses === 'forca' ? 'forca' : 'mente', TRAINING.spellCast);
    h.model.attack();
    emitirCombate({ tipo: 'habilidade', ator: h.index, habilidade: spell });
    this.audio.skill(spell);
    this.training?.onAction(h, 'ativa');
    this.refreshSpells(h);
  }

  /** Dodge: a quick dash with a short invulnerability window. */
  dodge(this: Game, h: Hero): void {
    if (h.dodgeCd > 0 || h.body.dashing) return;
    const p = h.body;
    const inp = h === this.p1 ? this.input.read() : h.input;
    let dx: number;
    let dz: number;
    if (Math.hypot(inp.moveX, inp.moveY) > 0.2) {
      const sin = Math.sin(h.rig.yaw);
      const cos = Math.cos(h.rig.yaw);
      dx = -sin * inp.moveY + cos * inp.moveX;
      dz = -cos * inp.moveY - sin * inp.moveX;
    } else {
      // No direction held: hop backwards.
      dx = -Math.sin(p.facing);
      dz = -Math.cos(p.facing);
    }
    // A remote monster dashes on its own device (it sends where it ends up).
    if (!h.remote) p.dash(dx, dz, DODGE.distance / DODGE.time, DODGE.time);
    h.invuln = Math.max(h.invuln, DODGE.iframes);
    h.dodgeCd = DODGE.cooldown * (1 - (h.mods?.dodgeCd ?? 0));
    h.resting = false;
    if (h === this.p1) this.count('esquivas');
    h.model.esquivar();
    this.audio.jump();
    this.training?.onAction(h, 'esquivar');
  }

  /** The lock-on target if it is alive and within `range` (else null). */
  lockTarget(this: Game, h: Hero, range: number): WildState | null {
    const w = h.lock;
    if (!w || w.mode === 'morto') return null;
    return Math.hypot(w.x - h.body.x, w.z - h.body.z) <= range ? w : null;
  }

  /** Q / R3: lock the nearest wild in front of the camera, or let go. */
  toggleLock(this: Game, h: Hero): void {
    if (h.lock) {
      h.lock = null;
      this.overlay.remove(`lock-on-${h.index}`);
      return;
    }
    const p = h.body;
    const camYaw = h.rig.yaw + Math.PI;
    const w = this.combat.inCone(p.x, p.z, camYaw, LOCK_RANGE, 0.9)[0] ?? this.combat.inRadius(p.x, p.z, 12)[0];
    if (!w) {
      this.toast(t('jogo.combate.toggleLock.nenhum_selvagem_por_perto'), 'info');
      return;
    }
    h.lock = w;
    this.overlay.set(`lock-on-${h.index}`, el('div', { class: 'lock-mark', 'aria-hidden': 'true' }, '◎'), 40);
    this.audio.click();
  }

  /** Keeps the camera on the locked wild; lets go when it faints or runs too far. */
  updateLock(this: Game, h: Hero, dt: number): void {
    const w = h.lock;
    if (!w) return;
    const p = h.body;
    const d = Math.hypot(w.x - p.x, w.z - p.z);
    if (w.mode === 'morto' || d > LOCK_RANGE + 8) {
      h.lock = null;
      this.overlay.remove(`lock-on-${h.index}`);
      return;
    }
    const want = Math.atan2(-(w.x - p.x), -(w.z - p.z));
    h.rig.yaw += wrapAngle(want - h.rig.yaw) * Math.min(1, dt * 6);
    const y = this.world.heightAt(w.x, w.z) + 2.2 * CREATURES[w.species].size;
    this.overlay.move(`lock-on-${h.index}`, w.x, y, w.z);
  }

  /** Casco halves damage; Aura Ardente burns what is close every half second. */
  updateBuffs(this: Game, h: Hero, dt: number): void {
    h.dodgeCd = Math.max(0, h.dodgeCd - dt);
    h.casco = Math.max(0, h.casco - dt);
    if (h.aura <= 0) return;
    h.aura -= dt;
    h.auraTick -= dt;
    if (h.auraTick > 0) return;
    h.auraTick = 0.5;
    const s = h.session;
    if (!s) return;
    const p = h.body;
    const stats = effectiveStats(s);
    for (const w of this.combat.inRadius(p.x, p.z, h.auraRadius)) {
      const hit = rollHit(
        spellPower(stats, s.monster.level) * h.auraPower * (1 + (h.mods?.spell ?? 0)),
        w.defense,
        elementMultiplier('fogo', CREATURES[w.species].element),
        0,
        this.hitRng,
      );
      this.combat.hit(w, hit, { effect: 'queimar', power: hit.amount }, h.index);
    }
  }

  heal(this: Game, h: Hero, amount: number): void {
    const m = h.monster;
    if (!m || amount <= 0) return;
    const before = m.hp;
    m.hp = Math.min(m.maxHp, m.hp + amount);
    const got = Math.round(m.hp - before);
    if (got > 0) this.overlay.float(`+${got}`, 'float-heal', h.body.x, h.body.y + 1.8, h.body.z);
  }

  /** Damage multiplier the player takes: difficulty and assist mode. */
  damageTakenMult(this: Game): number {
    return DIFFICULTY_MODS[this.settings.game.difficulty].damageTaken * (this.settings.access.assist ? 0.5 : 1);
  }

  /**
   * Um golpe inimigo no herói. Fase 32: antes de tudo, aparar, guarda e esquiva perfeita (Combate 2.0).
   * `o.defesa`: como se defende (mordida e tiro são aparáveis; os especiais dos guardiões, só esquiva).
   * `o.deLonge`: tiro (não confere a distância da mordida). `o.resolvido`: a defesa já foi resolvida por quem chamou.
   */
  onBite(
    this: Game,
    h: Hero,
    w: WildState,
    raw0: number,
    o: { defesa?: DefesaGolpe; deLonge?: boolean; resolvido?: boolean; aoAparar?: () => void } = {},
  ): void {
    const s = h.session;
    if (!s || this.mode !== 'playing' || isDown(h.downState)) return;
    let raw = raw0;
    // Uma mordida só pega quem está perto de verdade: depois de um desmaio no mesmo quadro (o herói já acordou
    // na clareira), a mordida que o selvagem preparou antes não pode derrubá-lo de novo.
    if (!o.deLonge && !o.resolvido && Math.hypot(w.x - h.body.x, w.z - h.body.z) > 2.4 + sizeOf(w) * 0.8 + 2) return;
    if (!o.resolvido) {
      const d = this.defenderC2(h, w, o.defesa ?? 'aparavel');
      if (d.resultado === 'aparado') {
        // Mordida aparada: o selvagem fica tonto um instante (a janela do contra-golpe).
        if (!o.deLonge) applyEffect(w, 'atordoar', 1);
        o.aoAparar?.();
        return;
      }
      if (d.resultado === 'esquivaPerfeita') return;
      if (d.resultado === 'esquivou') {
        this.overlay.float(t('jogo.combate.onBite.esquivou'), 'float-good', h.body.x, h.body.y + 1.8, h.body.z, 0.8);
        return;
      }
      raw *= d.danoMult;
    }
    if (h.invuln > 0) {
      this.overlay.float(t('jogo.combate.onBite.esquivou'), 'float-good', h.body.x, h.body.y + 1.8, h.body.z, 0.8);
      return;
    }
    // Voar não dá imunidade, mas quem voa alto demais fica fora do alcance de um selvagem de perto.
    if (!alcancaCorpoACorpo(h.body.flight.estado, h.body.altitude)) {
      this.overlay.float(t('jogo.combate.onBite.voou_alto'), 'float-good', h.body.x, h.body.y + 1.8, h.body.z, 0.8);
      return;
    }
    const m = s.monster;
    const stats = effectiveStats(s);
    // Phase 32: the monster's numeric resistance (species base + affinity) to the wild's element.
    const wildEl = CREATURES[w.species].element;
    const mult = elementMultiplier(wildEl, speciesOf(m).element) * resistMult(monsterResists(m)[wildEl]) * this.damageTakenMult();
    // Lesma bodies are tougher (+defense from the base).
    const def = stats.defesa * (1 + baseMods(m.base).defense + (h.mods?.defense ?? 0)) * this.multDefesaConteudo(h);
    const hit = rollHit(raw * (h.casco > 0 ? 0.5 : 1), def, mult, 0.05, this.hitRng);
    h.resting = false;
    emitirCombate({ tipo: 'golpeSofrido', alvo: h.index });
    this.audio.hurt();
    h.shake = Math.min(1, h.shake + 0.45);
    if (this.sandbox && this.cheats.god) {
      this.overlay.float('0', 'float-bad', h.body.x, h.body.y + 1.8, h.body.z);
      return;
    }
    m.hp = Math.max(0, m.hp - hit.amount);
    this.overlay.float(`-${hit.amount}`, 'float-bad', h.body.x, h.body.y + 1.8, h.body.z);
    this.trainStat(h, 'defesa', hit.amount * TRAINING.hurtPerHp);
    if (m.hp <= 0) this.knockOut(h);
  }

  onDefeated(this: Game, h: Hero, w: WildState): void {
    const s = h.session;
    if (!s) return;
    if (this.chefeNovoDerrotado(h, w)) return;
    if (w.boss) {
      this.onBossDefeated(h, w, w.boss);
      return;
    }
    const species = w.species;
    if (!isWildSpecies(species)) return;
    const def = CREATURES[species];
    const r = rollRewards(def, w.level, s.monster.level, this.hitRng);
    // Elites give three times the XP and Brilhos, and always something rare.
    const mult = w.elite ? ELITE_REWARD : 1;
    const xp = r.xp * mult;
    const brilhos = r.brilhos * mult;
    s.wallet += brilhos;
    s.kills[species] = (s.kills[species] ?? 0) + 1;
    const got: string[] = [`+${xp} XP`, `+${brilhos} ✦`];
    let full = false;
    for (const [id, qty] of r.items) {
      const n = addItem(s.inventory, id, qty);
      if (n > 0) got.push(`${n}× ${ITEMS[id].name}`);
      if (n < qty) full = true;
    }
    // Phase 10: forge patterns and finished pieces.
    if (this.hitRng() < PATTERN_DROP) {
      const pat = patternFor(s.gear, biomaPai(def.biome), this.hitRng);
      if (pat && learnRecipe(s.gear, pat)) got.push(`molde: ${GEAR_BASES[pat].name}`);
    }
    if (this.hitRng() < GEAR_DROP && s.gear.bag.length < GEAR_BAG) {
      const it = dropGear(s.gear, biomaPai(def.biome), w.level, this.hitRng);
      s.gear.bag.push(it);
      got.push(`${gearName(it)} (${RARITIES[it.rarity].name})`);
    }
    if (w.elite) got.push(...this.eliteLoot(s, species, w.level));
    if (!s.world.seen.includes(species)) s.world.seen.push(species);
    this.questEvents({ type: 'kill', species, level: w.level, biome: biomaPai(def.biome) }, h);
    this.audio.defeat();
    // XP first: level-up toasts then sit above the loot line instead of pushing it out.
    this.grantXp(h, xp);
    this.toast(
      t('jogo.combate.onDefeated.nv_derrotado', {
        who: this.who(h),
        valor: w.elite ? '★ ' : '',
        nome: def.name,
        level: w.level,
        lista: got.join(', '),
        valor2: full ? t('jogo.combate.onDefeated.bolsa_cheia') : '',
      }),
      'good',
    );
    this.overlay.float(`+${xp} XP`, 'float-good', w.x, this.world.heightAt(w.x, w.z) + 1.6, w.z, 1.4);
  }

  /** An elite's guaranteed prize: a rare-or-better piece (or a tier 2 rune) and an essence of its element. */
  eliteLoot(this: Game, s: Session, species: WildSpeciesId, level: number): string[] {
    const def = CREATURES[species];
    const got: string[] = [];
    s.world.stats.elites++;
    if (this.hitRng() < 0.6 && s.gear.bag.length < GEAR_BAG) {
      const pool = GEAR_BASE_IDS.filter((id) => GEAR_BASES[id].biome === def.biome || GEAR_BASES[id].starter);
      const base = pool[Math.floor(this.hitRng() * pool.length)];
      const it = rollGear(base, level, this.hitRng() < 0.25 ? 'epico' : 'raro', s.gear.nextUid++, this.hitRng, def.element);
      s.gear.bag.push(it);
      got.push(`${gearName(it)} (${RARITIES[it.rarity].name})`);
    } else {
      const rune = runeId(RUNE_FAMILIES[Math.floor(this.hitRng() * RUNE_FAMILIES.length)], 2);
      if (addItem(s.inventory, rune, 1) > 0) got.push(`1× ${ITEMS[rune].name}`);
    }
    const m = s.monster;
    const have = m.essences[def.element] ?? 0;
    if (have < 9) {
      m.essences[def.element] = have + 1;
      got.push(t('jogo.combate.eliteLoot.essencia', { nome: ELEMENTS[def.element].name }));
    }
    return got;
  }

  /** Wilds chase the nearest player they can (index-aligned with the heroes). */
  coopTargets(this: Game): CoopTarget[] {
    const p1 = this.p1.body;
    const live = this.mode === 'playing';
    return this.heroes.map((h) => (h.session ? { x: h.body.x, z: h.body.z, targetable: live && this.standing(h) } : { x: p1.x, z: p1.z, targetable: false }));
  }

  /** Every player close to a defeat gets their own rewards (loot is per player). */
  onWildDefeated(this: Game, w: WildState, by: number): void {
    const share = lootShare(
      w.x,
      w.z,
      this.heroes.map((h) => ({ x: h.body.x, z: h.body.z, active: !!h.session })),
      by,
    );
    for (const i of share.length ? share : [0]) this.asFor(this.heroes[i], () => this.onDefeated(this.heroes[i], w));
  }
}
