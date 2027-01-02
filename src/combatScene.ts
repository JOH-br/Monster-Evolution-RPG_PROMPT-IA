import * as THREE from 'three';
import { wrapAngle } from './core/math';
import { mulberry32, type Rng } from './core/rng';
import { ELEMENTS } from './data/elements';
import type { SpellDef } from './data/spells';
import { CREATURES, ELITE_AFFIX, ELITE_CHANCE, ELITE_SIZE, type BossId, type CreatureId } from './data/bosses';
import { Effects } from './render/effects';
import type { Ancora } from './render/fx/motor';
import { visualDeHabilidade } from './data/vfx';
import { SculptCreature } from './render/sculpt/sculptCreature';
import { designGenome } from './systems/body';
import type { Hit } from './systems/combat';
import { setupBoss } from './systems/boss';
import { nearestTarget, type CoopTarget } from './systems/coop';
import {
  canBeElite,
  createWild,
  damageWild,
  makeElite,
  pickSpawnPoint,
  rollAffixes,
  spawnWildAt,
  stepWild,
  type SafeZone,
  type SpawnGround,
  type WildContext,
  type WildState,
  type WildGround,
} from './systems/wild';
import { CHEFES, isChefeId } from './data/chefes';
import { montarRosto } from './render/chefesNovos';
import type { NetFx, NetWild } from './net/protocol';
import { el, textoDe } from './ui/dom';
import type { WorldOverlay } from './ui/worldOverlay';

import { t as tr } from './i18n';
export const MAX_WILDS = 10;
const SPAWN_EVERY = 1.6;
const DESPAWN_DISTANCE = 115;
const FADE_TIME = 0.9;

export interface CombatHooks {
  /** Damage of a spell hit on a wild (the game knows the monster's stats). */
  spellHit(spell: SpellDef, w: WildState, owner: number): Hit;
  /** A bite reached the player: raw damage before defense. */
  bite(w: WildState, raw: number, target: number): void;
  windup(w: WildState): void;
  /** `by`: the player who landed the last hit (co-op). */
  defeated(w: WildState, by: number): void;
  hitSound(crit: boolean): void;
  /** Boss fights: runs before the wild AI; true keeps the boss still this step. */
  bossStep?(w: WildState, dt: number): boolean;
  /** Duel (phase 13): a projectile reached another player. */
  heroHit?(spell: SpellDef, owner: number, target: number): void;
  /** LAN host (phase 14): something remote players should see too (numbers, projectiles, bursts). */
  fx?(fx: NetFx): void;
  /**
   * Fase 32 (Combate 2.0): o contexto da IA de um selvagem neste passo. O bando troca o destino e tira a mordida
   * de quem está sem token; o chefe novo não morde (os golpes dele são da luta). null: fica parado este passo.
   */
  wildCtx?(w: WildState, base: WildContext): WildContext | null;
  /** Fase 32: um golpe vai cair num selvagem. Devolve o golpe ajustado (escudeiro, chefe novo) ou null (não entra). */
  beforeHit?(w: WildState, hit: Hit, by: number): Hit | null;
  /** Fase 32: um selvagem nasceu sozinho no mundo (pode chamar o bando). */
  spawned?(w: WildState): void;
}

/** Elites are a size bigger. */
export const sizeOf = (w: WildState): number => CREATURES[w.species].size * (w.elite ? ELITE_SIZE : 1);

interface WildView {
  state: WildState;
  aura: THREE.Mesh | null;
  hitbox: THREE.Mesh | null;
  model: SculptCreature;
  tag: HTMLElement;
  fill: HTMLElement;
  lastHp: number;
}

interface Projectile {
  spell: SpellDef;
  /** Projétil do pool de efeitos (fase 28): núcleo, halo e fita, sem malha nem material próprios. */
  fx: number;
  x: number;
  y: number;
  z: number;
  dx: number;
  dz: number;
  travelled: number;
  /** Player who cast it (-1: a picture of the host's projectile on a LAN remote, it hits nothing). */
  owner: number;
  color: number;
}

/** Past this distance a wild skips IK and limb motion (only the body bobs). */
const LOD_DISTANCE = 40;

/** Physical skills (no element) flash a warm white. */
const colorOf = (spell: SpellDef) => (spell.element ? new THREE.Color(ELEMENTS[spell.element].color).getHex() : 0xfff1d6);

/** Wild monsters, projectiles and spell effects: AI from systems/wild, visuals here. */
export class CombatScene {
  readonly group = new THREE.Group();
  readonly effects = new Effects();
  private readonly views = new Map<number, WildView>();
  private readonly projectiles: Projectile[] = [];
  /** Co-op: who hit each wild last (gets the defeat), and who put its status on (pair combos). */
  private readonly lastHitBy = new Map<number, number>();
  private readonly statusBy = new Map<number, number>();
  private spawnTurn = 0;
  /** Duel: players that projectiles can hit (null outside a duel). */
  heroTargets: Array<{ index: number; x: number; y: number; z: number }> | null = null;
  private rng: Rng = mulberry32(1);
  private nextId = 1;
  private time = 0;
  private lookTargets: readonly CoopTarget[] = [];
  private spawnTimer = 0;
  private hitboxes = false;
  private readonly hitboxGeo = new THREE.RingGeometry(0.95, 1, 32).rotateX(-Math.PI / 2);
  private readonly hitboxMat = new THREE.MeshBasicMaterial({ color: 0xff4d6d, transparent: true, opacity: 0.8, depthWrite: false });
  enabled = false;
  /** Wild max HP multiplier (difficulty). Applies to wilds created from now on. */
  wildHpMult = 1;
  /** Phase 15: levels added to natural spawns (Novo Jogo+), and a pause for them (Fenda runs). */
  levelBonus = 0;
  spawnPaused = false;

  /** O chão de agora: o do mundo, ou o de um espaço interno (masmorra) enquanto o herói está dentro. */
  private ground: SpawnGround;
  private chaoAtual: WildGround | null = null;

  constructor(
    private readonly mundo: SpawnGround,
    private readonly overlay: WorldOverlay,
    private readonly safe: { x: number; z: number },
    private readonly hooks: CombatHooks,
  ) {
    this.ground = mundo;
    this.group.add(this.effects.group);
  }

  /**
   * Fases 31 e 32: dentro de uma masmorra os selvagens (e o chefe da sala final) andam no chão e batem nas paredes
   * do espaço (`jogo.mapa31.espaco.chao`); null volta ao mundo. O bioma de nascer continua o do mundo.
   */
  usarChao(chao: (WildGround & { slopeAt(x: number, z: number): number }) | null): void {
    if (chao === this.chaoAtual) return;
    this.chaoAtual = chao;
    const m = this.mundo;
    this.ground = chao
      ? {
          heightAt: (x, z) => chao.heightAt(x, z),
          slopeAt: (x, z) => chao.slopeAt(x, z),
          waterLevel: chao.waterLevel,
          limit: chao.limit,
          resolve: (x, z, r) => chao.resolve(x, z, r),
          biomeAt: (x, z) => m.biomeAt(x, z),
          spawnBiomeAt: m.spawnBiomeAt ? (x, z) => m.spawnBiomeAt!(x, z) : undefined,
        }
      : m;
  }

  /** A altura do chão de agora (o do espaço dentro de uma masmorra). */
  alturaDoChao(x: number, z: number): number {
    return this.ground.heightAt(x, z);
  }

  /** New adventure: fresh RNG and a first batch of wilds around the player. */
  start(seed: number, px: number, pz: number): void {
    this.clear();
    this.rng = mulberry32(seed ^ 0x5eed);
    this.enabled = true;
    for (let i = 0; i < 6; i++) this.trySpawn(px, pz);
  }

  clear(): void {
    for (const id of [...this.views.keys()]) this.removeWild(id);
    for (const p of this.projectiles) this.dropProjectile(p);
    this.projectiles.length = 0;
    this.effects.particles.clear();
    this.enabled = false;
  }

  get wilds(): WildState[] {
    return [...this.views.values()].map((v) => v.state);
  }

  /** Fase 28: pés (já no chão), altura, direção e modelo de um selvagem, para os efeitos o seguirem. */
  efeitoDoSelvagem(id: number): { x: number; y: number; z: number; altura: number; yaw: number; modelo: THREE.Object3D } | null {
    const v = this.views.get(id);
    if (!v || v.state.mode === 'morto') return null;
    const r = v.model.root.position;
    return { x: r.x, y: r.y, z: r.z, altura: sizeOf(v.state) * 1.3, yaw: v.state.facing, modelo: v.model.root };
  }

  /** After the player faints every wild loses interest. */
  calmAll(): void {
    for (const v of this.views.values()) {
      if (v.state.mode !== 'morto') {
        v.state.mode = 'voltar';
        v.state.angry = 0;
      }
    }
  }

  /** Anything hostile close by (resting is not allowed then). */
  threatNear(px: number, pz: number, radius: number): boolean {
    return this.wilds.some((w) => (w.mode === 'perseguir' || w.mode === 'preparar') && Math.hypot(w.x - px, w.z - pz) < radius);
  }

  spawn(species: CreatureId, level: number, x: number, z: number, elite = false): WildState {
    const w = createWild(this.nextId++, species, level, x, z, this.rng);
    if (elite) makeElite(w, rollAffixes(Math.max(level, 15), this.rng));
    this.addView(w);
    return w;
  }

  /** A boss for its arena fight. */
  spawnBoss(boss: BossId, level: number, x: number, z: number, hpMult: number, wins: number): WildState {
    const w = setupBoss(createWild(this.nextId++, boss, level, x, z, this.rng), boss, wins, hpMult);
    this.addView(w);
    return w;
  }

  despawn(id: number): void {
    this.removeWild(id);
  }

  find(id: number): WildState | null {
    return this.views.get(id)?.state ?? null;
  }

  /** Villages (phase 11): wilds neither spawn nor walk in. */
  zones: SafeZone[] = [];
  /** Night makes aggressive wilds notice from further away. */
  aggroMult = 1;

  private trySpawn(px: number, pz: number): void {
    const p = pickSpawnPoint(this.ground, this.rng, px, pz, this.safe.x, this.safe.z, this.zones);
    if (!p) return;
    let w = spawnWildAt(this.nextId++, this.ground, p.x, p.z, this.safe.x, this.safe.z, this.rng);
    if (this.levelBonus > 0) w = createWild(w.id, w.species, w.level + this.levelBonus, w.x, w.z, this.rng);
    if (canBeElite(w.level) && this.rng() < ELITE_CHANCE) makeElite(w, rollAffixes(w.level, this.rng));
    this.addView(w);
    this.hooks.spawned?.(w);
  }

  /** Fase 32: o ícone do papel do bando no nome do selvagem (e a dica no título). */
  markRole(id: number, icon: string, hint: string): void {
    const v = this.views.get(id);
    const name = v?.tag.querySelector('.wild-name');
    if (!v || !name || v.tag.querySelector('.wild-role')) return;
    name.prepend(el('span', { class: 'wild-role', title: hint, 'aria-label': hint }, `${icon} `));
  }

  /** O modelo de um selvagem (efeitos dos chefes novos: rosto, reflexos). */
  modelOf(id: number): SculptCreature | null {
    return this.views.get(id)?.model ?? null;
  }

  /** Sandbox: red rings showing how close an attack has to land. */
  setHitboxes(on: boolean): void {
    this.hitboxes = on;
    for (const v of this.views.values()) this.syncHitbox(v);
  }

  private syncHitbox(v: WildView): void {
    if (this.hitboxes && !v.hitbox) {
      v.hitbox = new THREE.Mesh(this.hitboxGeo, this.hitboxMat);
      v.hitbox.scale.setScalar(sizeOf(v.state) * 0.7 + 0.6);
      this.group.add(v.hitbox);
    } else if (!this.hitboxes && v.hitbox) {
      this.group.remove(v.hitbox);
      v.hitbox = null;
    }
  }

  private addView(w: WildState): void {
    const def = CREATURES[w.species];
    if (this.wildHpMult !== 1) {
      w.maxHp = Math.max(1, Math.round(w.maxHp * this.wildHpMult));
      w.hp = w.maxHp;
    }
    // Bosses keep their designed colours; elites wear the rare palette; one in four common wilds
    // the variant one, so a herd is not all clones.
    const chefe = isChefeId(w.species) ? w.species : null;
    const big = !!w.boss || !!chefe;
    const palette = big ? 0 : w.elite ? 2 : w.id % 4 === 3 ? 1 : 0;
    const genome = designGenome(def.look, def.body.base, def.body.stage, def.body.parts, palette);
    // Cada selvagem com o próprio rosto (ARTE, fase 25): a semente é o id, então dois da mesma espécie não são iguais.
    if (!big) genome.faceSeed = w.id;
    // Elites grow their parts a size up; bosses and elites glow at the edges.
    if (w.elite)
      for (const slot of Object.keys(genome.parts) as Array<keyof typeof genome.parts>)
        genome.parts[slot] = { ...genome.parts[slot], tier: Math.min(4, genome.parts[slot].tier + 1) };
    const model = new SculptCreature(genome, { role: big ? 'boss' : 'wild', aura: big ? 0xb48cff : w.elite ? 0xffc43d : undefined });
    // Chefe novo (fase 32): rosto próprio, montado no osso da cabeça no lugar do rosto genérico.
    if (chefe) model.usarRostoProprio((r) => montarRosto(CHEFES[chefe].rosto, r));
    model.root.name = w.boss ? `boss-${w.boss}` : chefe ? `chefe-${chefe}` : `wild-${w.id}`;
    model.root.scale.setScalar(sizeOf(w));
    this.group.add(model.root);
    let aura: THREE.Mesh | null = null;
    if (w.elite || big) {
      aura = new THREE.Mesh(
        new THREE.RingGeometry(0.8, 1, 40).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: big ? 0xb48cff : 0xffc43d, transparent: true, opacity: 0.65, depthWrite: false }),
      );
      aura.scale.setScalar(sizeOf(w) * 1.1);
      this.group.add(aura);
    }
    const fill = el('span', { class: 'wild-fill' });
    const affixes = w.elite ? w.elite.map((a) => `${ELITE_AFFIX[a].icon} ${ELITE_AFFIX[a].name}`).join(' · ') : '';
    const tag = el(
      'div',
      { class: `wild-tag ${def.temperament === 'agressivo' ? 'hostile' : ''} ${w.elite ? 'elite' : ''} ${big ? 'hidden' : ''}`, 'data-wild': String(w.id) },
      el(
        'span',
        { class: 'wild-name' },
        textoDe(() => `${w.elite ? '★ ' : ''}${def.name} `),
        el(
          'b',
          {},
          textoDe(() => tr('jogo.combatScene.addView.nv', { level: w.level })),
        ),
      ),
      w.elite ? el('small', { class: 'wild-affixes' }, affixes) : null,
      el('span', { class: 'wild-bar' }, fill),
    );
    this.overlay.set(`wild-${w.id}`, tag, w.elite ? 40 : 30);
    const view: WildView = { state: w, aura, hitbox: null, model, tag, fill, lastHp: w.hp };
    this.views.set(w.id, view);
    this.syncHitbox(view);
  }

  private removeWild(id: number): void {
    const v = this.views.get(id);
    this.lastHitBy.delete(id);
    this.statusBy.delete(id);
    if (!v) return;
    this.group.remove(v.model.root);
    if (v.hitbox) this.group.remove(v.hitbox);
    if (v.aura) {
      this.group.remove(v.aura);
      v.aura.geometry.dispose();
      (v.aura.material as THREE.Material).dispose();
    }
    v.model.dispose();
    this.overlay.remove(`wild-${id}`);
    this.views.delete(id);
  }

  // ---------- Queries for the player's attacks ----------

  /** Living wilds within `range` (plus their size) and `arc` radians of `facing`. Nearest first. */
  inCone(px: number, pz: number, facing: number, range: number, arc: number): WildState[] {
    return this.wilds
      .filter((w) => {
        if (w.mode === 'morto') return false;
        const d = Math.hypot(w.x - px, w.z - pz);
        if (d > range + sizeOf(w) * 0.6) return false;
        const ang = Math.atan2(w.x - px, w.z - pz);
        return d < 0.8 || Math.abs(wrapAngle(ang - facing)) <= arc;
      })
      .sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz));
  }

  inRadius(px: number, pz: number, radius: number): WildState[] {
    return this.inCone(px, pz, 0, radius, Math.PI);
  }

  // ---------- Hits ----------

  /** Applies a hit: number in the air, red flash, status effect, fainting. */
  hit(w: WildState, hit0: Hit, opts: Parameters<typeof damageWild>[2] = {}, by = 0): void {
    const v = this.views.get(w.id);
    const y = this.ground.heightAt(w.x, w.z) + 1.6 * sizeOf(w);
    if (w.invulnT > 0) {
      this.overlay.float(tr('jogo.combatScene.hit.imune'), 'float-miss', w.x, y, w.z, 0.7);
      this.hooks.fx?.({ k: 'float', text: tr('jogo.combatScene.hit.imune'), cls: 'float-miss', x: w.x, y, z: w.z });
      return;
    }
    // Fase 32: o golpe pode mudar (guarda do escudeiro, mecânicas do chefe novo) ou não entrar (o gancho avisa na tela).
    const hit = this.hooks.beforeHit ? this.hooks.beforeHit(w, hit0, by) : hit0;
    if (!hit) return;
    const tag = hit.mult > 1 ? ' !' : hit.mult < 1 ? ' …' : '';
    const cls = hit.crit ? 'float-crit' : 'float-hit';
    this.overlay.float(`${hit.amount}${tag}`, cls, w.x, y, w.z);
    this.hooks.fx?.({ k: 'float', text: `${hit.amount}${tag}`, cls, x: w.x, y, z: w.z });
    v?.model.hurt();
    this.hooks.hitSound(hit.crit);
    this.lastHitBy.set(w.id, by);
    if (opts.effect) this.statusBy.set(w.id, by);
    if (damageWild(w, hit.amount, opts)) this.hooks.defeated(w, by);
  }

  /** Who put the wild's current status on (co-op pair combos). */
  statusOwner(id: number): number | undefined {
    return this.statusBy.get(id);
  }

  launch(spell: SpellDef, x: number, y: number, z: number, yaw: number, owner = 0): void {
    const color = colorOf(spell);
    this.addProjectile(spell, color, x, y, z, yaw, owner);
    this.hooks.fx?.({ k: 'shot', c: color, x, y, z, yaw, sp: spell.speed, rg: spell.range });
  }

  private addProjectile(spell: SpellDef, color: number, x: number, y: number, z: number, yaw: number, owner: number): void {
    const v = visualDeHabilidade(spell);
    const fx = this.effects.motor.projetil(color, v.brilha, spell.kind === 'projetil' && v.trilha);
    this.effects.motor.moverProjetil(fx, x, y, z);
    this.projectiles.push({ spell, fx, x, y, z, dx: Math.sin(yaw), dz: Math.cos(yaw), travelled: 0, owner, color });
  }

  /** Devolve o projétil ao pool de efeitos (a fita some sozinha). */
  private dropProjectile(p: Projectile): void {
    this.effects.motor.soltarProjetil(p.fx);
  }

  /** Preparo da habilidade (início do clipe): carga de cor no ponto de saída. */
  skillPrep(spell: SpellDef, x: number, y: number, z: number, yaw?: number, ancora?: Ancora | null): void {
    this.effects.preparo(visualDeHabilidade(spell), x, y, z, yaw, ancora);
  }

  /** Impacto da habilidade, no quadro do evento 'impacto' do clipe: forma do elemento e do ramo. */
  skillImpact(spell: SpellDef, x: number, y: number, z: number, yaw?: number, ancora?: Ancora | null): void {
    this.effects.impacto(visualDeHabilidade(spell), x, y, z, yaw, ancora);
  }

  ring(spell: SpellDef, x: number, y: number, z: number, radius: number): void {
    const c = colorOf(spell);
    this.effects.ring(x, y, z, radius, c);
    this.hooks.fx?.({ k: 'ring', c, x, y, z, r: radius });
  }

  burst(spell: SpellDef, x: number, y: number, z: number): void {
    this.fxBurst(x, y, z, colorOf(spell), 0.5);
  }

  private fxBurst(x: number, y: number, z: number, c: number, size: number): void {
    this.effects.burst(x, y, z, c, size);
    this.hooks.fx?.({ k: 'burst', c, x, y, z, s: size });
  }

  // ---------- LAN remote (phase 14): the host's wilds, drawn here ----------

  private readonly netTargets = new Map<number, { x: number; z: number; f: number }>();

  /** Matches the wilds to the host's snapshot: new ones appear, missing ones go, the rest glide to their spot. */
  netSync(list: readonly NetWild[]): void {
    const seen = new Set<number>();
    for (const n of list) {
      seen.add(n.id);
      let w = this.find(n.id);
      if (w && w.species !== (n.b ?? n.sp)) {
        this.removeWild(n.id);
        w = null;
      }
      if (!w) {
        w = n.b ? setupBoss(createWild(n.id, n.b, n.lv, n.x, n.z, this.rng), n.b, 0, 1) : createWild(n.id, n.sp, n.lv, n.x, n.z, this.rng);
        if (n.el) makeElite(w, n.el);
        w.facing = n.f;
        this.addView(w);
      } else if (Math.hypot(w.x - n.x, w.z - n.z) > 12) {
        w.x = n.x;
        w.z = n.z;
      }
      w.level = n.lv;
      w.hp = n.hp;
      w.maxHp = n.mhp;
      w.mode = n.m;
      w.deadT = n.dt;
      this.netTargets.set(n.id, { x: n.x, z: n.z, f: n.f });
    }
    for (const id of [...this.views.keys()]) if (!seen.has(id)) this.removeWild(id);
    for (const id of [...this.netTargets.keys()]) if (!seen.has(id)) this.netTargets.delete(id);
  }

  /** Smooths the wilds between two snapshots. */
  netTick(dt: number): void {
    if (dt <= 0) return;
    const k = Math.min(1, dt * 10);
    for (const [id, t] of this.netTargets) {
      const w = this.find(id);
      if (!w) continue;
      const ox = w.x;
      const oz = w.z;
      w.x += (t.x - w.x) * k;
      w.z += (t.z - w.z) * k;
      w.facing += wrapAngle(t.f - w.facing) * k;
      w.moved = Math.hypot(w.x - ox, w.z - oz) / dt;
    }
  }

  /** Draws an effect the host saw (no damage here). */
  applyFx(fx: NetFx): void {
    if (fx.k === 'float') this.overlay.float(fx.text, fx.cls, fx.x, fx.y, fx.z, fx.cls === 'float-miss' ? 0.7 : 1.1);
    else if (fx.k === 'burst') this.effects.burst(fx.x, fx.y, fx.z, fx.c, fx.s);
    else if (fx.k === 'ring') this.effects.ring(fx.x, fx.y, fx.z, fx.r, fx.c);
    else {
      const look = { id: 'rede', name: '', speed: fx.sp, range: fx.rg, radius: 0.5 } as unknown as SpellDef;
      this.addProjectile(look, fx.c, fx.x, fx.y, fx.z, fx.yaw, -1);
    }
  }

  // ---------- Frame ----------

  /**
   * `targets`: the players (co-op has several; each wild goes for the nearest one it can).
   * `frozen`: menus and pause keep everything still but still draw.
   */
  /** Mesh detail follows the graphics preset. */
  refreshDetail(): void {
    for (const v of this.views.values()) v.model.refreshDetail();
  }

  update(dt: number, targets: readonly CoopTarget[], frozen: boolean): void {
    const step = frozen ? 0 : dt;
    this.lookTargets = targets;
    this.time += step;
    const home = targets[0] ?? { x: this.safe.x, z: this.safe.z, targetable: false };
    const nearest = (x: number, z: number) => Math.min(...targets.map((t) => Math.hypot(t.x - x, t.z - z)), Infinity);
    if (this.enabled && !frozen) {
      this.spawnTimer -= dt;
      const alive = this.wilds.filter((w) => w.mode !== 'morto').length;
      if (this.spawnTimer <= 0 && alive < MAX_WILDS && !this.spawnPaused) {
        this.spawnTimer = SPAWN_EVERY;
        // Spawns take turns around each player.
        const at = targets[this.spawnTurn++ % Math.max(1, targets.length)] ?? home;
        this.trySpawn(at.x, at.z);
      }
      this.updateProjectiles(dt);
    } else if (!frozen && this.projectiles.length) {
      // LAN remote: the projectiles are pictures, they only fly.
      this.updateProjectiles(dt);
    }

    for (const [id, v] of this.views) {
      const w = v.state;
      if (this.enabled && !frozen) {
        const ti = nearestTarget(w.x, w.z, targets);
        const t = ti >= 0 ? targets[ti] : home;
        const rooted = w.boss ? (this.hooks.bossStep?.(w, dt) ?? false) : false;
        const base: WildContext = {
          px: t.x,
          pz: t.z,
          playerTargetable: ti >= 0,
          safeX: this.safe.x,
          safeZ: this.safe.z,
          zones: this.zones,
          aggroMult: this.aggroMult,
          dt,
          rng: this.rng,
        };
        const ctx = rooted ? null : this.hooks.wildCtx ? this.hooks.wildCtx(w, base) : base;
        const r = ctx ? stepWild(w, ctx, this.ground) : {};
        if ('died' in r && r.died) this.hooks.defeated(w, this.lastHitBy.get(w.id) ?? 0);
        if ('windup' in r && r.windup) this.hooks.windup(w);
        if ('bite' in r && r.bite) this.hooks.bite(w, r.bite, Math.max(0, ti));
        const far = !w.boss && nearest(w.x, w.z) > DESPAWN_DISTANCE && w.mode !== 'perseguir';
        if (far || (w.mode === 'morto' && w.deadT > FADE_TIME)) {
          this.removeWild(id);
          continue;
        }
      }
      this.updateView(v, step, nearest(v.state.x, v.state.z) > LOD_DISTANCE);
    }
    this.effects.update(step);
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const d = p.spell.speed * dt;
      p.x += p.dx * d;
      p.z += p.dz * d;
      p.travelled += d;
      const groundY = this.ground.heightAt(p.x, p.z);
      p.y = Math.max(p.y, groundY + 0.5);
      this.effects.motor.moverProjetil(p.fx, p.x, p.y, p.z);
      const target = this.wilds.find((w) => w.mode !== 'morto' && Math.hypot(w.x - p.x, w.z - p.z) < p.spell.radius + sizeOf(w) * 0.7);
      if (p.owner < 0) {
        // A picture: stops on whatever it meets; the host already did the damage.
        if (target || p.travelled > p.spell.range || groundY > p.y + 0.3) {
          this.dropProjectile(p);
          this.projectiles.splice(i, 1);
        }
        continue;
      }
      if (target) {
        this.hit(
          target,
          this.hooks.spellHit(p.spell, target, p.owner),
          { effect: p.spell.effect, power: p.spell.power * 20, knock: p.spell.knock, fromX: p.x - p.dx, fromZ: p.z - p.dz },
          p.owner,
        );
        this.fxBurst(p.x, p.y, p.z, p.color, 0.8);
      }
      // Duel: the other players are targets too.
      const hero =
        !target && this.heroTargets ? this.heroTargets.find((t) => t.index !== p.owner && Math.hypot(t.x - p.x, t.z - p.z) < p.spell.radius + 0.7) : undefined;
      if (hero) {
        this.hooks.heroHit?.(p.spell, p.owner, hero.index);
        this.fxBurst(p.x, p.y, p.z, p.color, 0.8);
      }
      if (target || hero || p.travelled > p.spell.range || groundY > p.y + 0.3) {
        if (!target) this.effects.burst(p.x, p.y, p.z, p.color, 0.5);
        this.dropProjectile(p);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateView(v: WildView, dt: number, far: boolean): void {
    const w = v.state;
    const def = CREATURES[w.species];
    const y = Math.max(this.ground.heightAt(w.x, w.z), this.ground.waterLevel - 0.3);
    v.model.root.position.set(w.x, y, w.z);
    v.model.root.rotation.y = w.facing;
    v.hitbox?.position.set(w.x, y + 0.08, w.z);
    if (v.aura) {
      v.aura.position.set(w.x, y + 0.1, w.z);
      v.aura.rotation.y += dt * 0.8;
      (v.aura.material as THREE.MeshBasicMaterial).opacity = w.invulnT > 0 ? 0.95 : 0.55 + Math.sin(this.time * 4) * 0.15;
      v.aura.visible = w.mode !== 'morto';
    }
    if (w.mode === 'morto') {
      const t = Math.min(1, w.deadT / FADE_TIME);
      v.model.root.scale.setScalar(sizeOf(w) * (1 - t));
      v.tag.classList.add('hidden');
    }
    // Engaged wilds stare at the nearest player; calm ones glance around.
    let look: { x: number; y: number; z: number } | null = null;
    const engaged = w.mode === 'perseguir' || w.mode === 'preparar';
    let best = engaged ? 16 : 6;
    for (const t of this.lookTargets) {
      const d = Math.hypot(t.x - w.x, t.z - w.z);
      if (d < best) {
        best = d;
        look = { x: t.x, y: this.ground.heightAt(t.x, t.z) + 0.9, z: t.z };
      }
    }
    v.model.animate(dt, {
      speedNorm: w.moved / (def.speed * w.speedMult),
      grounded: true,
      swimming: false,
      landed: false,
      windup: w.mode === 'preparar',
      far,
      look,
      mood: w.hp < w.maxHp * 0.3 ? 'dor' : engaged || w.boss ? 'bravo' : 'neutro',
      fainted: w.mode === 'morto',
    });
    this.overlay.move(`wild-${w.id}`, w.x, y + 1.7 * sizeOf(w) + 0.4, w.z);
    if (v.lastHp !== w.hp) {
      v.lastHp = w.hp;
      v.fill.style.width = `${((w.hp / w.maxHp) * 100).toFixed(1)}%`;
    }
    v.tag.classList.toggle('engaged', w.mode === 'perseguir' || w.mode === 'preparar' || w.hp < w.maxHp);
  }
}
