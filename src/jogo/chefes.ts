import * as THREE from 'three';
import { nextRiftTier, recordRift, RIFT, riftModifierOf, riftPlan, riftSpawnPoints, riftUnlocked, type RiftPlan } from '../systems/endgame';
import { ELEMENTS } from '../data/elements';
import { effectiveAffinity, type Session } from '../systems/session';
import { type DialogOption } from '../ui/dialogBox';
import { ARENA_LEASH, BOSS_IDS, BOSSES, rematchHp, type BossId } from '../data/bosses';
import { bossLevel, bossReward, startFight, stepBoss, type BossFight } from '../systems/boss';
import { coopBossMult, isDown } from '../systems/coop';
import { type WildState } from '../systems/wild';
import { pruneSkills } from '../systems/skills';
import { dayOf } from '../systems/training';
import { GEAR_BAG, RARITIES } from '../data/gear';
import { gearName, rollGear } from '../systems/gear';
import { PART_SLOT_LABEL, PARTS } from '../data/body';
import { Hero } from '../hero';
import { BOSS_ARENAS } from '../data/places';
import { RIFT_COLOR } from './comum';
import type { Game } from '../game';

import { t as tr, fmtLista } from '../i18n';
/** Chefes e Fenda: luta, passos do chefe, lacaios, mutações, altares e ondas da Fenda. Parte da classe Game: os métodos rodam com `this` = o jogo (veja docs/planos/fase-35.md). */
export class ChefesPart {
  /** Why this boss will not wake up now, or null. */
  bossBlock(this: Game, s: Session, id: BossId): string | null {
    const def = BOSSES[id];
    if (this.sandbox) return null;
    if (s.monster.level < def.minLevel) return tr('jogo.chefes.bossBlock.dorme_aqui_volte_nivel', { nome: def.name, minLevel: def.minLevel });
    if (id === 'vazio' && !s.world.bossWins.vazio && s.world.quests.c3_vazio?.state !== 'ativa') return tr('jogo.chefes.bossBlock.fenda_esta_selada_siga');
    return null;
  }

  /** Walking into an arena wakes its guardian (the first time; rematches start at the altar). */
  updateBoss(this: Game, h: Hero): void {
    const s = h.session;
    if (!s) return;
    const mo = this.mutationOffer;
    if (mo && this.mode === 'playing' && this.time >= mo.at) {
      this.mutationOffer = null;
      this.offerMutation(mo.id);
    }
    // A beaten guardian's altar glows: rematch and mutation live there.
    for (const [id, altar] of this.altars) altar.setAwake((s.world.bossWins[id] ?? 0) > 0);
    const p = h.body;
    const f = this.fight;
    if (f) {
      const def = BOSSES[f.boss];
      if (!this.combat.find(f.wildId)) {
        this.endFight(false);
        return;
      }
      if (this.players.every((o) => Math.hypot(o.body.x - f.cx, o.body.z - f.cz) > def.arena + ARENA_LEASH)) {
        this.endFight(false);
        this.toast(tr('jogo.chefes.updateBoss.voce_saiu_arena_volta', { nome: def.name }), 'warn');
      }
      return;
    }
    if (this.mode !== 'playing') return;
    for (const id of BOSS_IDS) {
      const a = BOSS_ARENAS[id];
      const def = BOSSES[id];
      const d = Math.hypot(p.x - a.x, p.z - a.z);
      if (d > def.arena + 12) this.bossHinted.delete(id);
      if (d > def.arena * 0.7 || (s.world.bossWins[id] ?? 0) > 0) continue;
      const block = this.bossBlock(s, id);
      if (block) {
        if (!this.bossHinted.has(id)) {
          this.bossHinted.add(id);
          this.toast(block, 'info');
        }
        continue;
      }
      this.startBoss(h, id);
      return;
    }
  }

  /** `nivel`: a corrida de chefes (fase 38) acorda o chefe num nível fixo. */
  startBoss(this: Game, h: Hero, id: BossId, nivel?: number): void {
    const s = h.session;
    if (!s || this.fight || this.c2.chefe) return;
    const def = BOSSES[id];
    const a = BOSS_ARENAS[id];
    const wins = s.world.bossWins[id] ?? 0;
    const level = nivel ?? bossLevel(id, wins);
    // The arena belongs to the boss: ordinary wilds there leave.
    for (const w of this.combat.wilds) if (!w.boss && Math.hypot(w.x - a.x, w.z - a.z) < def.arena + 6) this.combat.despawn(w.id);
    const players = this.players.length;
    const w = this.combat.spawnBoss(id, level, a.x, a.z - 6, rematchHp(wins) * coopBossMult(players), wins);
    this.fight = startFight(id, w.id, a.x, a.z, wins);
    // The guardian rises from its altar: the stones come back when the fight ends.
    const altar = this.altars.get(id);
    if (altar) altar.group.visible = false;
    this.audio.setBattle(def.music, 0);
    this.toast(`☠ ${def.intro}`, 'bad');
    if (wins) this.toast(tr('jogo.chefes.startBoss.revanche_nivel_mais_forte', { valor: wins + 1, nome: def.name, level }), 'warn');
    if (players > 1) this.toast(tr('jogo.chefes.startBoss.co_op_tem_vida', { nome: def.name, n: Math.round((coopBossMult(players) - 1) * 100) }), 'info');
  }

  endFight(this: Game, won: boolean): void {
    const f = this.fight;
    if (!f) return;
    this.fight = null;
    if (!won) this.combat.despawn(f.wildId);
    const altar = this.altars.get(f.boss);
    if (altar) {
      altar.group.visible = true;
      altar.setAwake(won);
    }
    this.audio.setBattle(null);
    this.bossFx.update(null, (x, z) => this.world.heightAt(x, z), 0);
  }

  /** Runs inside the wild AI step of the boss: special attacks, hazards, phases, minions. */
  bossStep(this: Game, w: WildState, dt: number): boolean {
    const f = this.fight;
    if (!f || f.wildId !== w.id) return false;
    const def = BOSSES[f.boss];
    // It aims at the nearest player still standing; the marks catch anyone inside them.
    const players = this.players;
    const up = players.filter((o) => this.standing(o));
    const aim = up.sort((a, b) => Math.hypot(a.body.x - w.x, a.body.z - w.z) - Math.hypot(b.body.x - w.x, b.body.z - w.z))[0] ?? this.p1;
    const others = players.filter((o) => o !== aim);
    const live = this.mode === 'playing';
    const step = stepBoss(f, w, {
      px: aim.body.x,
      pz: aim.body.z,
      dt,
      rng: this.hitRng,
      targetable: live && this.standing(aim),
      others: others.map((o) => ({ x: o.body.x, z: o.body.z, targetable: live && this.standing(o) })),
    });
    // Fase 32: os especiais dos guardiões são marcas no chão: só a esquiva salva (aparar não vale).
    for (const hit of step.hits) this.onBite(hit.who === 0 ? aim : others[hit.who - 1], w, hit.raw, { defesa: 'esquivavel', deLonge: true });
    if (step.started.length) {
      this.audio.growl();
      this.avisoDoGuardiaoC2(w, step.started);
    }
    if (step.landed.some((t) => t.attack !== 'invocar')) this.audio.land();
    if (step.summon > 0) this.summonMinions(f, w, step.summon);
    if (step.enraged) this.toast(tr('jogo.chefes.bossStep.enfurece_golpes_especiais_vem', { nome: def.name }), 'bad');
    if (step.phaseChanged !== null) {
      const ph = def.phases[step.phaseChanged];
      this.toast(tr('jogo.chefes.bossStep.fase', { nome: def.name, valor: step.phaseChanged + 1, nome2: ph.name }), 'warn');
      this.audio.setBattle(def.music, step.phaseChanged);
      this.overlay.float(tr('jogo.chefes.bossStep.rugido'), 'float-crit', w.x, this.world.heightAt(w.x, w.z) + 4, w.z, 1.4);
    }
    return step.rooted;
  }

  summonMinions(this: Game, f: BossFight, boss: WildState, n: number): void {
    const def = BOSSES[f.boss];
    const near = this.combat.wilds.filter((x) => !x.boss && x.mode !== 'morto' && Math.hypot(x.x - f.cx, x.z - f.cz) < def.arena + 4).length;
    const count = Math.max(0, Math.min(n, 4 - near));
    const chamados: WildState[] = [];
    for (let i = 0; i < count; i++) {
      const a = this.hitRng() * Math.PI * 2;
      const m = this.combat.spawn(def.minion, Math.max(1, boss.level - 4), boss.x + Math.cos(a) * 4, boss.z + Math.sin(a) * 4);
      m.mode = 'perseguir';
      m.angry = 30;
      chamados.push(m);
    }
    // Fase 32: os ajudantes chegam em bando (vida em grupo e papéis), não com a dureza de quem anda sozinho.
    this.ajudantesDoGuardiaoC2(chamados);
    if (count) this.toast(tr('jogo.chefes.summonMinions.chamou_ajuda', { nome: def.name }), 'warn');
  }

  onBossDefeated(this: Game, h: Hero, w: WildState, id: BossId): void {
    const s = h.requireSession();
    const def = BOSSES[id];
    const wins = s.world.bossWins[id] ?? 0;
    const r = bossReward(id, wins, this.hitRng);
    s.world.bossWins[id] = wins + 1;
    s.wallet += r.brilhos;
    const got = [`+${r.xp} XP`, `+${r.brilhos} ✦`];
    const m = s.monster;
    if (r.skillPoints) {
      m.skills.bonus += r.skillPoints;
      got.push(tr('jogo.chefes.onBossDefeated.pontos_habilidade', { skillPoints: r.skillPoints }));
    }
    const have = m.essences[def.element] ?? 0;
    const ess = Math.min(9, have + r.essences) - have;
    if (ess > 0) {
      m.essences[def.element] = have + ess;
      got.push(tr('jogo.chefes.onBossDefeated.essencia', { n: ess, nome: ELEMENTS[def.element].name }));
    }
    // The guardian's piece always comes, even past the bag limit (free some space after).
    const it = rollGear(def.reward.gear, w.level, r.gearRarity, s.gear.nextUid++, this.hitRng, def.element);
    s.gear.bag.push(it);
    got.push(`${gearName(it)} (${RARITIES[it.rarity].name})${s.gear.bag.length > GEAR_BAG ? tr('jogo.chefes.onBossDefeated.mochila_acima_limite') : ''}`);
    if (r.mutation && !s.world.mutations.includes(id)) s.world.mutations.push(id);
    this.questEvents({ type: 'boss', boss: id }, h);
    this.endFight(true);
    this.audio.defeat();
    h.model.celebrate();
    this.grantXp(h, r.xp);
    this.toast(
      tr('jogo.chefes.onBossDefeated.derrotado', {
        who: this.who(h),
        nome: def.name,
        valor: wins ? tr('jogo.chefes.onBossDefeated.revanche', { valor: wins + 1 }) : '',
        lista: got.join(', '),
      }),
      'good',
      null,
      true,
    );
    this.overlay.float(`+${r.xp} XP`, 'float-good', w.x, this.world.heightAt(w.x, w.z) + 3, w.z, 1.6);
    this.saveNow();
    // Guests keep theirs at the altar (their save); only J1 gets the dialog now.
    if (r.mutation && h === this.p1) this.mutationOffer = { id, at: this.time + 1.5 };
  }

  /** After a first win: the guardian's exclusive part, now or later at the altar. */
  offerMutation(this: Game, id: BossId): void {
    const s = this.p1.session;
    if (!s || this.mode !== 'playing' || !s.world.mutations.includes(id)) return;
    const mu = BOSSES[id].reward.mutation;
    const cur = s.monster.parts[mu.slot];
    const text = tr('jogo.chefes.offerMutation.essencia_pulsa_altar_trocar', {
      nome: BOSSES[id].name,
      nome2: PARTS[cur.id].name,
      valor: PART_SLOT_LABEL[mu.slot],
      nome3: PARTS[mu.part].name,
      description: PARTS[mu.part].description,
    });
    this.openMenuScreen(this.dialog, () =>
      this.dialog.open(
        'Altar',
        BOSS_ARENAS[id].name,
        text,
        [
          { label: tr('jogo.chefes.offerMutation.aceitar_mutacao'), action: 'sim', primary: true },
          { label: tr('jogo.chefes.offerMutation.depois_fica_altar'), action: 'nao' },
        ],
        (a) => {
          this.closeMenu();
          if (a === 'sim') this.applyMutation(id);
          else this.toast(tr('jogo.chefes.offerMutation.mutacao_espera_altar_arena'), 'info');
        },
      ),
    );
  }

  applyMutation(this: Game, id: BossId): void {
    const h = this.p1;
    const s = h.requireSession();
    if (!s.world.mutations.includes(id)) return;
    const def = BOSSES[id];
    const mu = def.reward.mutation;
    const m = s.monster;
    m.parts[mu.slot] = { id: mu.part, tier: Math.max(m.parts[mu.slot].tier, 2), element: def.element };
    s.world.mutations = s.world.mutations.filter((b) => b !== id);
    const pruned = pruneSkills(m, effectiveAffinity(s));
    if (pruned.refund > 0) this.toast(tr('jogo.chefes.applyMutation.ramo_fechou_ponto_s', { lista: fmtLista(pruned.closed), n: pruned.refund }), 'info');
    h.model.setGenome(this.heroGenome(h, m));
    this.applyStageScale(h);
    h.model.celebrate();
    this.audio.jump();
    this.refreshSpells(h, true);
    this.toast(tr('jogo.chefes.applyMutation.mutacao', { nome: PARTS[mu.part].name }), 'good');
    this.saveNow();
  }

  /** The altar of a beaten guardian: unclaimed mutation and rematch. */
  useAltar(this: Game, id: BossId): void {
    const s = this.p1.requireSession();
    const def = BOSSES[id];
    const wins = s.world.bossWins[id] ?? 0;
    const opts: DialogOption[] = [];
    if (s.world.mutations.includes(id))
      opts.push({ label: tr('jogo.chefes.useAltar.mutacao', { nome: PARTS[def.reward.mutation.part].name }), action: 'mutacao', primary: true });
    opts.push(
      { label: tr('jogo.chefes.useAltar.revanche_nv', { bossLevel: bossLevel(id, wins) }), action: 'revanche', primary: !opts.length },
      { label: tr('jogo.chefes.useAltar.sair'), action: 'sair' },
    );
    const text = tr('jogo.chefes.useAltar.vitorias_revanche_nivel_mais', {
      nome: def.name,
      toLowerCase: def.title.toLowerCase(),
      wins,
      bossLevel: bossLevel(id, wins),
    });
    this.openMenuScreen(this.dialog, () =>
      this.dialog.open('Altar', BOSS_ARENAS[id].name, text, opts, (a) => {
        this.closeMenu();
        if (a === 'mutacao') this.applyMutation(id);
        else if (a === 'revanche') this.startBoss(this.p1, id);
      }),
    );
  }

  /** Top bar, ground marks, music and the altar crystals, every frame. */
  updateBossView(this: Game, dt: number): void {
    if (this.net?.joined) {
      this.updateNetBoss(this.net, dt);
      return;
    }
    const f = this.fight;
    const w = f ? this.combat.find(f.wildId) : null;
    this.bossFx.update(f, (x, z) => this.world.heightAt(x, z), dt);
    for (const a of this.altars.values()) a.update(this.time);
    if (!f || !w || this.mode === 'title' || this.mode === 'creating') {
      // Fase 32: sem guardião, a barra pode ser a de um chefe novo (ou a da Fenda, que vem depois).
      if (!this.barraDoChefeNovo(dt)) this.bossBar.show(null);
      return;
    }
    const def = BOSSES[f.boss];
    this.bossBar.show(
      {
        name: def.name,
        title: def.title,
        level: w.level,
        hp: w.hp,
        maxHp: w.maxHp,
        marks: def.phases.slice(1).map((ph) => ph.at),
        phase: f.phase,
        phaseName: def.phases[f.phase].name,
        immune: w.invulnT > 0,
      },
      dt,
    );
  }

  /** Fenda: waves of wilds around the portal against the clock; win to climb a tier. `especial`: desafio da semana ou Fenda sem fim (fase 38). */
  startRift(this: Game, especial?: RiftPlan): void {
    const h = this.p1;
    const s = h.session;
    if (!s || this.rift || this.fight || this.c2.chefe || this.net?.joined || (!especial && !riftUnlocked(s))) return;
    const plan = especial ?? riftPlan(nextRiftTier(s), s.monster.level, s.world.ng, riftModifierOf(dayOf(s.clock)));
    this.debugClearWilds();
    this.combat.spawnPaused = true;
    this.rift = { plan, wave: -1, ids: [], left: plan.seconds };
    this.nextRiftWave();
    if (especial) return;
    const rule = plan.modifier ? tr('jogo.chefes.startRift.regra_dia', { nome: plan.modifier.name, text: plan.modifier.text }) : '';
    this.toast(
      tr('jogo.chefes.startRift.fenda_ondas_s_nao', { tier: plan.tier, wavesLength: plan.waves.length, seconds: plan.seconds, rule }),
      'warn',
      'todos',
    );
  }

  nextRiftWave(this: Game): void {
    const r = this.rift;
    if (!r) return;
    r.wave++;
    const foes = r.plan.waves[r.wave];
    const y = this.world.heightAt(RIFT.x, RIFT.z);
    const onda = riftSpawnPoints(foes.length, r.wave).map((pt, i) => {
      const w = this.combat.spawn(foes[i].species, foes[i].level, pt.x, pt.z, foes[i].elite);
      w.angry = 120;
      this.combat.effects.burst(pt.x, this.world.heightAt(pt.x, pt.z) + 1, pt.z, RIFT_COLOR, 1.2);
      return w;
    });
    // Fase 32: a onda é um bando (vida em grupo e papéis pelo nível); os elites ficam de fora do bando.
    this.bandoDeOndaC2(onda.filter((w) => !w.elite));
    for (const w of onda) w.angry = 120;
    r.ids = onda.map((w) => w.id);
    this.combat.effects.ring(RIFT.x, y, RIFT.z, 9, RIFT_COLOR, 0.8);
    if (r.wave > 0) this.toast(tr('jogo.chefes.nextRiftWave.onda', { valor: r.wave + 1, wavesLength: r.plan.waves.length }), 'warn', 'todos');
  }

  updateRift(this: Game, dt: number): void {
    const s = this.p1.session;
    const unlocked = !!s && riftUnlocked(s) && !this.sandbox && this.mode !== 'title' && this.mode !== 'creating';
    this.riftModel.visible = unlocked;
    if (unlocked) {
      this.riftModel.rotation.y += dt * 0.6;
      (this.riftModel.children[1] as THREE.Mesh).rotation.z -= dt * 1.4;
      this.riftPuff -= dt;
      const p = this.p1.body;
      if (this.riftPuff <= 0 && Math.hypot(p.x - RIFT.x, p.z - RIFT.z) < 70) {
        this.riftPuff = this.rift ? 0.08 : 0.25;
        const y = this.world.heightAt(RIFT.x, RIFT.z);
        this.combat.effects.particles.emit({
          x: RIFT.x,
          y,
          z: RIFT.z,
          color: RIFT_COLOR,
          count: 3,
          speed: 1.6,
          shape: 'espiral',
          radius: 1.4,
          life: [1.2, 1.8],
          size: [0.12, 0.24],
        });
      }
    }
    const r = this.rift;
    if (!r) return;
    const h = this.p1;
    if (!s || this.mode === 'title' || this.mode === 'creating') {
      this.endRift(false, null);
      return;
    }
    if (this.mode === 'playing') r.left -= dt;
    const alive = r.ids.filter((id) => {
      const w = this.combat.find(id);
      return w && w.mode !== 'morto';
    }).length;
    this.bossBar.show({
      name: this.conteudo.modoFenda ? this.nomeDoModoFenda() : tr('jogo.chefes.updateRift.fenda', { tier: r.plan.tier }),
      title: tr('jogo.chefes.updateRift.onda_restante_s_s', {
        onda: r.wave + 1,
        total: r.plan.waves.length,
        n: alive,
        segundos: Math.ceil(Math.max(0, r.left)),
      }),
      level: r.plan.waves[r.wave][0].level,
      hp: Math.max(0, r.left),
      maxHp: r.plan.seconds,
      marks: [],
      phase: 0,
      phaseName: '',
      immune: false,
    });
    const away = Math.hypot(h.body.x - RIFT.x, h.body.z - RIFT.z) > RIFT.r;
    if (r.left <= 0) this.endRift(false, tr('jogo.chefes.updateRift.tempo_acabou_fenda_fechou'));
    else if (away) this.endRift(false, tr('jogo.chefes.updateRift.voce_afastou_fenda_fechou'));
    else if (isDown(h.downState)) this.endRift(false, tr('jogo.chefes.updateRift.voce_caiu_fenda_fechou'));
    else if (alive === 0) {
      if (r.wave + 1 >= r.plan.waves.length) this.endRift(true, null);
      else this.nextRiftWave();
    }
  }

  endRift(this: Game, won: boolean, why: string | null): void {
    const r = this.rift;
    if (!r) return;
    this.rift = null;
    this.combat.spawnPaused = false;
    this.debugClearWilds();
    this.bossBar.show(null);
    const h = this.p1;
    const s = h.session;
    if (!s) return;
    if (this.conteudo.modoFenda) {
      // Fase 38: desafio da semana e Fenda sem fim têm placar e prêmio próprios.
      if (!won && why) this.toast(why, 'bad', 'todos');
      this.fimDoModoFenda(won, won ? r.plan.waves.length : Math.max(0, r.wave), Math.max(0, r.left));
      return;
    }
    recordRift(s, r.plan.tier, won);
    this.questEvents({ type: 'rift', tier: r.plan.tier, won });
    if (won) {
      s.wallet += r.plan.reward.brilhos;
      this.grantXp(h, r.plan.reward.xp);
      const p = h.body;
      this.combat.effects.ring(p.x, p.y, p.z, 5, RIFT_COLOR, 0.8);
      this.combat.effects.particles.emit({
        x: p.x,
        y: p.y + 1,
        z: p.z,
        color: RIFT_COLOR,
        count: 60,
        speed: 6,
        gravity: 3,
        drag: 1.2,
        life: [0.8, 1.3],
        size: [0.16, 0.3],
      });
      this.audio.defeat();
      this.toast(
        tr('jogo.chefes.endRift.fenda_vencida_xp_proxima', { tier: r.plan.tier, xp: r.plan.reward.xp, brilhos: r.plan.reward.brilhos, valor: r.plan.tier + 1 }),
        'good',
        'todos',
      );
    } else if (why) {
      this.toast(why, 'bad', 'todos');
    }
    this.saveNow();
  }
}
