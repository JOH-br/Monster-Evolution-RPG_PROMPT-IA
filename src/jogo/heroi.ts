import * as THREE from 'three';
import { aplicarAparencia } from '../systems/aparencia';
import type { EmoteId } from '../render/sculpt/sculptCreature';
import { ELEMENTS } from '../data/elements';
import { BUFF_LABEL } from '../data/items';
import { genomeOf, speciesOf, walkSpeedFor, type MonsterState } from '../systems/monster';
import { baseMods } from '../systems/body';
import { addXp, trackExploration } from '../systems/progression';
import { effectiveAffinity, effectiveStats, tickBuffs, toleranceMods, type Session } from '../systems/session';
import { reviveAfterFaint, speedMultiplier, stepSurvival, type Environment } from '../systems/survival';
import { BIOMES } from '../world/biomes';
import { type SpellDef } from '../data/spells';
import { BOSSES } from '../data/bosses';
import { checkpoint } from '../systems/boss';
import { inRing, isDown, splitLayout, splitViewports, type ViewRect } from '../systems/coop';
import { ENERGY_REGEN, maxEnergyFor, REST, TRAINING } from '../systems/combat';
import { treeBranches } from '../systems/skills';
import { capacidadeFolego, estaVoando, FLIGHT, podeVoarAgora, poseDeVoo } from '../systems/flight';
import { correnteEm, RAIO_BUSCA_CORRENTE } from '../systems/correntes';
import { threatCount } from '../systems/music';
import { atmosferaEm } from '../world/atmosfera';
import type { Prop } from '../world/props';
import { GEAR_BASES, GEAR_SLOTS, RARITIES, RARITY_IDS } from '../data/gear';
import type { GearVisual } from '../render/creatureModel';
import { Hero } from '../hero';
import { VILLAGES } from '../data/places';
import { earnedRewards } from '../systems/achievements';
import { COSMETIC_PALETTES } from '../data/cosmetics';
import { isNight, WEATHER } from '../systems/worldtime';
import { subidaEmPonto } from '../world/vento';
import { NOMINAL_WALK, SPAWN, CONDITION_TOAST } from './comum';
import type { Game } from '../game';

import { t as tr } from '../i18n';
/** Lista reaproveitada da busca de pilares em volta do herói (sem lixo por quadro). */
const PILARES_PERTO: Prop[] = [];

/** Herói: sobrevivência, XP, desmaio, movimento, voo, pose, aparência, emotes e visão da câmera. Parte da classe Game: os métodos rodam com `this` = o jogo (veja docs/planos/fase-35.md). */
export class HeroiPart {
  /** What the model wears. */
  gearVisuals(this: Game, h: Hero): GearVisual[] {
    const s = h.session;
    if (!s) return [];
    const out: GearVisual[] = [];
    for (const slot of GEAR_SLOTS) {
      const it = s.gear.equipped[slot];
      if (!it) continue;
      const b = GEAR_BASES[it.base];
      const rar = RARITY_IDS.indexOf(it.rarity);
      out.push({ slot, look: b.look, color: b.color, gem: rar >= 2 ? parseInt(RARITIES[it.rarity].color.slice(1), 16) : undefined });
    }
    return out;
  }

  /** Survival, exploration XP and fainting for one step. `metres` is the distance walked in it. */
  updateMonster(this: Game, h: Hero, dt: number, metres: number): void {
    const s = h.session;
    if (!s) return;
    const m = s.monster;
    const p = h.body;
    s.clock += dt;
    for (const id of tickBuffs(s, dt)) this.toast(tr('jogo.heroi.updateMonster.efeito_acabou', { valor: BUFF_LABEL[id] }), 'info');

    const wading = this.world.heightAt(p.x, p.z) < this.world.waterLevel;
    const env: Environment = {
      ambientC: this.airAt(s, p.x, p.z),
      inWater: p.inWater || wading,
      drinking: wading,
      exertion: p.speed / NOMINAL_WALK,
    };
    const frozenSurvival = this.sandbox && this.cheats.freezeSurvival ? { ...m.survival } : null;
    const hungerBefore = m.survival.fome;
    const thirstBefore = m.survival.sede;
    const tick = stepSurvival(m, env, dt, {
      affinity: effectiveAffinity(s),
      mods: toleranceMods(s),
      restRegen: h.resting ? REST.regen * this.bonusDescansoAqui(h) : 1,
      restDrain: h.resting ? REST.drain : 1,
    });
    if (this.settings.access.assist) {
      // Assist mode: hunger and thirst drop at half the speed.
      if (m.survival.fome < hungerBefore) m.survival.fome += (hungerBefore - m.survival.fome) / 2;
      if (m.survival.sede < thirstBefore) m.survival.sede += (thirstBefore - m.survival.sede) / 2;
    }
    // Rain refills thirst a little.
    const rain = WEATHER[this.weather].thirst;
    if (rain > 0) m.survival.sede = Math.min(100, m.survival.sede + rain * dt);
    // Phase 22: the Oásis cistern gives water slowly to anyone inside the village.
    if ((s.world.builds.oasis ?? []).includes('cisterna') && Math.hypot(VILLAGES.oasis.x - p.x, VILLAGES.oasis.z - p.z) < VILLAGES.oasis.radius)
      m.survival.sede = Math.min(100, m.survival.sede + 0.6 * dt);
    if (frozenSurvival) m.survival = frozenSurvival;
    const maxEnergy = maxEnergyFor(effectiveStats(s));
    const regen = Math.max(0.2, 1 + (h.mods?.energyRegen ?? 0));
    // Fase 36: comidas mudam a fome e a energia; o desafio da semana pode deixar a energia escassa.
    const nec = this.necessidadesConteudo(h, s);
    if (nec.fome !== 1 && m.survival.fome < hungerBefore) m.survival.fome = hungerBefore - (hungerBefore - m.survival.fome) * nec.fome;
    s.energy = Math.min(maxEnergy, s.energy + ENERGY_REGEN * regen * nec.energia * (h.resting ? REST.energy : 1) * dt);
    for (const k of Object.keys(s.cooldowns)) {
      s.cooldowns[k] -= dt;
      if (s.cooldowns[k] <= 0) delete s.cooldowns[k];
    }
    h.invuln = Math.max(0, h.invuln - dt);
    this.updateBuffs(h, dt);
    this.updateLock(h, dt);

    for (const c of tick.conditions) {
      if (h.conditions.includes(c)) continue;
      const msg = CONDITION_TOAST[c];
      if (msg) this.toast(this.withKeys(msg[0]), msg[1]);
      if (h === this.p1 && (c === 'hipotermia' || c === 'hipertermia')) this.count(c);
    }
    h.conditions = tick.conditions;

    if (tick.fainted && !(this.sandbox && this.cheats.god)) {
      this.knockOut(h);
      return;
    }
    if (tick.fainted) m.hp = Math.max(1, m.hp);

    const biome = this.world.biomeAt(p.x, p.z);
    const explore = trackExploration(m, biome, metres);
    if (explore.newBiome) this.toast(tr('jogo.heroi.updateMonster.descobriu_xp', { nome: BIOMES[explore.newBiome].name, xp: explore.xp }), 'good');
    this.grantXp(h, explore.xp);
  }

  grantXp(this: Game, h: Hero, xp: number): void {
    const m = h.monster;
    if (!m || xp <= 0) return;
    for (const up of addXp(m, xp)) {
      h.model.celebrate();
      this.levelFx(h);
      this.audio.levelUp();
      this.toast(tr('jogo.heroi.grantXp.chegou_ao_nivel', { nome: m.name, level: up.level }), 'good');
    }
  }

  /** Golden sparks around a monster that went up a level. */
  levelFx(this: Game, h: Hero): void {
    const p = h.body;
    this.combat.effects.particles.emit({
      x: p.x,
      y: p.y + 0.1,
      z: p.z,
      color: 0xffe27a,
      count: 40,
      speed: 2.2,
      shape: 'espiral',
      radius: 0.9,
      life: [0.9, 1.4],
      size: [0.14, 0.26],
    });
    this.combat.effects.ring(p.x, p.y, p.z, 2.4, 0xffe27a, 0.6);
  }

  /** The colour of a monster's element, for its effects. */
  elementColor(this: Game, h: Hero): number {
    const el = speciesOf(h.requireSession().monster).element;
    return new THREE.Color(ELEMENTS[el].color).getHex();
  }

  faint(this: Game, h: Hero): void {
    const s = h.session;
    if (!s) return;
    const m = s.monster;
    h.downState.down = 0;
    h.downState.revive = 0;
    // Someone still standing keeps the fight going: no reset of the wilds or the boss.
    const othersUp = this.players.some((o) => o !== h && this.standing(o));
    if (h === this.p1) {
      this.count('desmaios');
      this.cancelWave(tr('jogo.heroi.faint.voce_desmaiou_defesa_aldeia'));
    }
    reviveAfterFaint(m);
    const lost = Math.floor(s.wallet * 0.1);
    s.wallet -= lost;
    const f = this.fight;
    if (f) {
      // Checkpoint: wake at the arena edge (towards the clearing); the boss goes back to its phase start.
      const def = BOSSES[f.boss];
      const dx = SPAWN.x - f.cx;
      const dz = SPAWN.z - f.cz;
      const d = Math.hypot(dx, dz) || 1;
      const side = h.index * 1.6;
      h.body.placeAt(f.cx + (dx / d) * (def.arena + 5) + side, f.cz + (dz / d) * (def.arena + 5), this.world, Math.atan2(-dx, -dz));
    } else {
      h.body.placeAt(SPAWN.x + h.index * 1.6, SPAWN.z, this.world);
    }
    h.rig.snapBehind(h.body.facing);
    h.warp++;
    h.conditions = [];
    h.resting = false;
    h.lock = null;
    this.overlay.remove(`lock-on-${h.index}`);
    if (h === this.p1) this.training?.cancel();
    if (!othersUp) this.combat.calmAll();
    if (f) {
      const w = this.combat.find(f.wildId);
      if (w && !othersUp) {
        checkpoint(f, w);
        f.cd = 6;
      }
      this.asFor(h, () =>
        this.toast(
          tr('jogo.heroi.faint.desmaiou_acordou_beira_arena', {
            who: this.who(h),
            nome: m.name,
            valor: lost ? tr('jogo.heroi.faint.perdeu_brilhos', { lost }) : '',
            nome2: BOSSES[f.boss].name,
            valor2: f.phase + 1,
          }),
          'bad',
        ),
      );
      return;
    }
    this.toast(
      tr('jogo.heroi.faint.desmaiou_acordou_clareira', { who: this.who(h), nome: m.name, valor: lost ? tr('jogo.heroi.faint.perdeu_brilhos', { lost }) : '' }),
      'bad',
      h,
    );
  }

  /**
   * Voo (fase 30): o corpo tem asas e o ramo "voo", e nenhum bloqueio de luta, Fenda, ringue, queda ou água está ativo.
   * Guarda em `h.vooMotivo` o texto do aviso quando o voo está proibido (null sem asas: não há o que avisar).
   */
  podeVoar(this: Game, h: Hero, s: Session): boolean {
    const p = h.body;
    const r = podeVoarAgora(s.monster.base, s.monster.parts.costas.id, treeBranches(s.monster), {
      luta: this.lutaDeChefeAtiva(),
      fenda: !!this.rift,
      ringue: inRing(p.x, p.z),
      caido: isDown(h.downState),
      naAgua: p.inWater,
    });
    h.vooMotivo = r.motivo;
    return r.pode;
  }

  /**
   * Luta de chefe em andamento: a clássica (`fight`) ou qualquer outra que marque `bloqueiosDeVoo`
   * (a luta de chefe novo do RPG faz `bloqueiosDeVoo.add('chefe')`). Sem voo enquanto for verdade.
   */
  lutaDeChefeAtiva(this: Game): boolean {
    return !!this.fight || this.bloqueiosDeVoo.size > 0;
  }

  /**
   * Corrente e ameaça em volta do corpo (fase 30), antes do passo: a subida da coluna do pilar de vento
   * mais perto e se há selvagem caçando por perto (aí a corrente ainda sobe, mas gasta fôlego).
   */
  arEmVolta(this: Game, h: Hero, s: Session, aoArLivre = true): void {
    const p = h.body;
    p.emCombate = threatCount(this.combat.wilds, [p]) > 0;
    // Dentro de um espaço (masmorra, casa, Toca) as coordenadas são locais: não há pilar nem corrente.
    if (!aoArLivre) {
      p.correnteSubida = 0;
      return;
    }
    const pilares = this.grid.perto(p.x, p.z, RAIO_BUSCA_CORRENTE, PILARES_PERTO);
    let temPilar = false;
    for (const q of pilares) if (q.kind === 'pilarVento') temPilar = true;
    // O vento da região só é lido quando há pilar por perto (quase nunca fora do planalto).
    p.correnteSubida = temPilar ? correnteEm(pilares, p.x, p.z, p.altitude, atmosferaEm(this.world, p.x, p.z, s.clock).vento) : 0;
  }

  /** Voando, o golpe físico faz 0,75 do dano (fase 30). */
  danoNoAr(this: Game, h: Hero): number {
    return estaVoando(h.body.flight.estado) ? FLIGHT.danoCorpoArAr : 1;
  }

  /** Voando, magia e projétil custam 1,25 da energia (fase 30). Golpes físicos custam o normal. */
  custoNoAr(this: Game, h: Hero, spell: SpellDef): number {
    const magica = spell.uses !== 'forca';
    return spell.cost * (magica && estaVoando(h.body.flight.estado) ? FLIGHT.custoMagiaNoAr : 1);
  }

  /** Walking, running, jumping and swimming for one player. Returns the metres moved. */
  moveHero(this: Game, h: Hero, inp: { moveX: number; moveY: number; sprint: boolean; jump: boolean; fly?: boolean }, simDt: number): number {
    const s = h.requireSession();
    const p = h.body;
    const still = isDown(h.downState);
    const bm = baseMods(s.monster.base);
    p.applyBase(bm);
    this.efeitosNoCorpo(h, s);
    p.walkSpeed = walkSpeedFor(effectiveStats(s)) * speedMultiplier(s.monster.survival) * bm.speed * Math.max(0.5, 1 + (h.mods?.speed ?? 0));
    p.flightAllowed = this.podeVoar(h, s);
    // Fase 31: dentro de um espaço (masmorra, casa, Toca) não se voa; o aviso diz por quê.
    if (p.flightAllowed && this.dentroDeEspaco()) {
      p.flightAllowed = false;
      h.vooMotivo = tr('jogo.heroi.moveHero.sem_voo_lugar_fechado');
    }
    p.flightCapacity = capacidadeFolego(effectiveStats(s).velocidade);
    const x0 = p.x;
    const z0 = p.z;
    const move = still
      ? { x: 0, y: 0, sprint: false, jump: false, fly: false }
      : { x: inp.moveX, y: inp.moveY, sprint: inp.sprint, jump: inp.jump, fly: !!inp.fly };
    // Fase 31: dentro de um espaço, o chão e as paredes são os dele (e não há vento).
    const chao = this.chaoDoHeroi(h);
    p.subidaVento = chao === this.world ? subidaEmPonto(this.world, this.world.config.seed, p.x, p.z, s.clock) : 0;
    this.arEmVolta(h, s, chao === this.world);
    p.update(simDt, move, h.rig.yaw, chao, this.colisaoDoHeroi(h));
    const metres = Math.hypot(p.x - x0, p.z - z0);
    if (h.resting && (metres > 0.02 || move.jump)) {
      h.resting = false;
      this.toast(tr('jogo.heroi.moveHero.parou_descansar', { who: this.who(h) }), 'info');
    }
    if (move.sprint && metres > 0) this.trainStat(h, 'velocidade', metres * TRAINING.sprintPerMetre);
    return metres;
  }

  moveGuest(this: Game, g: Hero, simDt: number): void {
    const s = g.requireSession();
    const invert = this.settings.controls.invertY ? -1 : 1;
    g.rig.rotate(g.input.lookX, g.input.lookY * invert);
    const metres = this.moveHero(g, g.input, simDt);
    if (!isDown(g.downState)) this.updateMonster(g, simDt, metres);
    // The world's time is J1's.
    s.clock = this.p1.requireSession().clock;
  }

  /** Camera, model pose and name tag of one player (downed players lie on their side). */
  poseHero(this: Game, h: Hero, animDt: number, dt: number): void {
    const p = h.body;
    const chao = this.chaoDoHeroi(h);
    h.rig.update(dt, p.x, p.y, p.z, (x, z) => chao.heightAt(x, z), chao.waterLevel);
    const cam = h === this.p1 ? this.gfx.camera : h.camera;
    if (cam) {
      cam.position.set(h.rig.position.x, h.rig.position.y, h.rig.position.z);
      cam.lookAt(h.rig.target.x, h.rig.target.y, h.rig.target.z);
      if (h.shake > 0) {
        h.shake = Math.max(0, h.shake - dt * 1.8);
        const a = this.settings.access;
        if (a.screenShake && !a.reduceMotion) {
          const k = h.shake * h.shake * 0.45;
          const t = this.time * 38;
          cam.position.x += Math.sin(t * 1.3) * k;
          cam.position.y += Math.sin(t * 1.7 + 1) * k;
          cam.position.z += Math.sin(t * 1.1 + 2) * k;
        }
      }
    }
    h.model.root.position.set(p.x, p.y, p.z);
    h.model.root.rotation.y = p.facing;
    h.model.root.rotation.z = 0;
    h.model.animate(animDt, {
      speedNorm: p.speed / p.walkSpeed,
      grounded: p.grounded,
      swimming: p.inWater,
      landed: p.landed,
      look: this.heroLook(h),
      mood: this.heroMood(h),
      fainted: isDown(h.downState),
      voo: poseDeVoo(p.flight.estado),
    });
    if (h !== this.p1) this.overlay.move(`hero-${h.index}`, p.x, p.y + 2.2 * h.stageScale, p.z);
  }

  /** Emotes this profile can use (more unlock with achievements). */
  unlockedEmotes(this: Game): EmoteId[] {
    return ['acenar', 'dancar', 'pular', 'dormir', ...this.extraEmotes()];
  }

  /** Unlocked by achievements (phase 22). */
  extraEmotes(this: Game): EmoteId[] {
    return earnedRewards(this.prof)
      .filter((r) => r.kind === 'emote')
      .map((r) => r.id as EmoteId);
  }

  playEmote(this: Game, h: Hero, id: EmoteId): void {
    if (isDown(h.downState)) return;
    h.model.playEmote(id);
    if (h === this.p1) this.count('emotes');
  }

  /** The hero's body, with the chosen reward colours for the local player. */
  heroGenome(this: Game, h: Hero, m: MonsterState): ReturnType<typeof genomeOf> {
    const g = genomeOf(m);
    const id = h === this.p1 ? this.prof.palette : null;
    const pal = id ? COSMETIC_PALETTES[id]?.palette : undefined;
    const base = pal ? { ...g, palette: { ...pal }, glow: pal.core } : g;
    // Fase 36: as cores escolhidas no editor de aparência (só do monstro do próprio save).
    const ap = h.session?.monster === m ? h.session.extras.aparencia : null;
    return ap ? aplicarAparencia(base, ap) : base;
  }

  /** What the monster looks at: the locked wild, else the closest one that is close. */
  heroLook(this: Game, h: Hero): { x: number; y: number; z: number } | null {
    const p = h.body;
    const w = h.lock && h.lock.mode !== 'morto' ? h.lock : this.combat.inRadius(p.x, p.z, 9)[0];
    if (!w) return null;
    return { x: w.x, y: this.world.heightAt(w.x, w.z) + 0.8, z: w.z };
  }

  heroMood(this: Game, h: Hero): string {
    const m = h.session?.monster;
    if (!m) return 'neutro';
    if (m.hp < m.maxHp * 0.3) return 'dor';
    if (m.survival.fome < 20 || m.survival.sede < 20) return 'triste';
    const p = h.body;
    if (this.combat.inRadius(p.x, p.z, 12).some((w) => w.mode === 'perseguir' || w.mode === 'preparar')) return 'bravo';
    if (p.speed < 0.2 && isNight(h.session!.clock)) return 'sono';
    return 'neutro';
  }

  /** One view, or a split screen with a camera per player. Returns the rectangles when split. */
  renderViews(this: Game): ViewRect[] | null {
    const players = this.screens;
    const split = players.length > 1 && this.mode !== 'title' && this.mode !== 'creating';
    const W = window.innerWidth;
    const H = window.innerHeight;
    const layout = split ? splitLayout(players.length, W, H) : 'single';
    if (layout !== this.splitKey) {
      this.splitKey = layout;
      document.body.dataset.split = layout;
      if (layout === 'single') {
        this.gfx.resize();
        this.coopHud.clear();
      }
    }
    if (!split) {
      this.gfx.render();
      return null;
    }
    const rects = splitViewports(players.length, W, H);
    this.gfx.renderViews(players.map((h, k) => ({ camera: h === this.p1 || !h.camera ? this.gfx.camera : h.camera, rect: rects[k] })));
    return rects;
  }
}
