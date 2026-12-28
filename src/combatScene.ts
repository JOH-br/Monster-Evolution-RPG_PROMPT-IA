import * as THREE from 'three';
import { wrapAngle } from './core/math';
import { mulberry32, type Rng } from './core/rng';
import { ELEMENTS } from './data/elements';
import type { SpellDef } from './data/spells';
import { WILD_SPECIES, type WildSpeciesId } from './data/wild';
import { buildProjectileMesh, Effects } from './render/effects';
import { CreatureModel } from './render/creatureModel';
import { designGenome } from './systems/body';
import type { Hit } from './systems/combat';
import { createWild, damageWild, pickSpawnPoint, spawnWildAt, stepWild, type SafeZone, type SpawnGround, type WildState } from './systems/wild';
import { el } from './ui/dom';
import type { WorldOverlay } from './ui/worldOverlay';

export const MAX_WILDS = 10;
const SPAWN_EVERY = 1.6;
const DESPAWN_DISTANCE = 115;
const FADE_TIME = 0.9;

export interface CombatHooks {
  /** Damage of a spell hit on a wild (the game knows the monster's stats). */
  spellHit(spell: SpellDef, w: WildState): Hit;
  /** A bite reached the player: raw damage before defense. */
  bite(w: WildState, raw: number): void;
  windup(w: WildState): void;
  defeated(w: WildState): void;
  hitSound(crit: boolean): void;
}

interface WildView {
  state: WildState;
  hitbox: THREE.Mesh | null;
  model: CreatureModel;
  tag: HTMLElement;
  fill: HTMLElement;
  lastHp: number;
}

interface Projectile {
  spell: SpellDef;
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  dx: number;
  dz: number;
  travelled: number;
}

function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) m.dispose();
  });
}

/** Past this distance a wild skips IK and limb motion (only the body bobs). */
const LOD_DISTANCE = 40;

/** Physical skills (no element) flash a warm white. */
const colorOf = (spell: SpellDef) => (spell.element ? new THREE.Color(ELEMENTS[spell.element].color).getHex() : 0xfff1d6);

/** Wild monsters, projectiles and spell effects: AI from systems/wild, visuals here. */
export class CombatScene {
  readonly group = new THREE.Group();
  private readonly effects = new Effects();
  private readonly views = new Map<number, WildView>();
  private readonly projectiles: Projectile[] = [];
  private rng: Rng = mulberry32(1);
  private nextId = 1;
  private spawnTimer = 0;
  private hitboxes = false;
  private readonly hitboxGeo = new THREE.RingGeometry(0.95, 1, 32).rotateX(-Math.PI / 2);
  private readonly hitboxMat = new THREE.MeshBasicMaterial({ color: 0xff4d6d, transparent: true, opacity: 0.8, depthWrite: false });
  enabled = false;
  /** Wild max HP multiplier (difficulty). Applies to wilds created from now on. */
  wildHpMult = 1;

  constructor(
    private readonly ground: SpawnGround,
    private readonly overlay: WorldOverlay,
    private readonly safe: { x: number; z: number },
    private readonly hooks: CombatHooks,
  ) {
    this.group.add(this.effects.group);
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
    for (const p of this.projectiles) this.group.remove(p.mesh);
    this.projectiles.length = 0;
    this.enabled = false;
  }

  get wilds(): WildState[] {
    return [...this.views.values()].map((v) => v.state);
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

  spawn(species: WildSpeciesId, level: number, x: number, z: number): WildState {
    const w = createWild(this.nextId++, species, level, x, z, this.rng);
    this.addView(w);
    return w;
  }

  /** Villages (phase 11): wilds neither spawn nor walk in. */
  zones: SafeZone[] = [];
  /** Night makes aggressive wilds notice from further away. */
  aggroMult = 1;

  private trySpawn(px: number, pz: number): void {
    const p = pickSpawnPoint(this.ground, this.rng, px, pz, this.safe.x, this.safe.z, this.zones);
    if (!p) return;
    this.addView(spawnWildAt(this.nextId++, this.ground, p.x, p.z, this.safe.x, this.safe.z, this.rng));
  }

  /** Sandbox: red rings showing how close an attack has to land. */
  setHitboxes(on: boolean): void {
    this.hitboxes = on;
    for (const v of this.views.values()) this.syncHitbox(v);
  }

  private syncHitbox(v: WildView): void {
    if (this.hitboxes && !v.hitbox) {
      v.hitbox = new THREE.Mesh(this.hitboxGeo, this.hitboxMat);
      v.hitbox.scale.setScalar(WILD_SPECIES[v.state.species].size * 0.7 + 0.6);
      this.group.add(v.hitbox);
    } else if (!this.hitboxes && v.hitbox) {
      this.group.remove(v.hitbox);
      v.hitbox = null;
    }
  }

  private addView(w: WildState): void {
    const def = WILD_SPECIES[w.species];
    if (this.wildHpMult !== 1) {
      w.maxHp = Math.max(1, Math.round(w.maxHp * this.wildHpMult));
      w.hp = w.maxHp;
    }
    // One in four wilds wears the variant palette, so a herd is not all clones.
    const model = new CreatureModel(designGenome(def.look, def.body.base, def.body.stage, def.body.parts, w.id % 4 === 3 ? 1 : 0));
    model.root.name = `wild-${w.id}`;
    model.root.scale.setScalar(def.size);
    this.group.add(model.root);
    const fill = el('span', { class: 'wild-fill' });
    const tag = el(
      'div',
      { class: `wild-tag ${def.temperament === 'agressivo' ? 'hostile' : ''}` },
      el('span', { class: 'wild-name' }, `${def.name} `, el('b', {}, `Nv ${w.level}`)),
      el('span', { class: 'wild-bar' }, fill),
    );
    this.overlay.set(`wild-${w.id}`, tag, 30);
    const view: WildView = { state: w, hitbox: null, model, tag, fill, lastHp: w.hp };
    this.views.set(w.id, view);
    this.syncHitbox(view);
  }

  private removeWild(id: number): void {
    const v = this.views.get(id);
    if (!v) return;
    this.group.remove(v.model.root);
    if (v.hitbox) this.group.remove(v.hitbox);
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
        if (d > range + WILD_SPECIES[w.species].size * 0.6) return false;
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
  hit(w: WildState, hit: Hit, opts: Parameters<typeof damageWild>[2] = {}): void {
    const v = this.views.get(w.id);
    const y = this.ground.heightAt(w.x, w.z) + 1.6 * WILD_SPECIES[w.species].size;
    const tag = hit.mult > 1 ? ' !' : hit.mult < 1 ? ' …' : '';
    this.overlay.float(`${hit.amount}${tag}`, hit.crit ? 'float-crit' : 'float-hit', w.x, y, w.z);
    v?.model.hurt();
    this.hooks.hitSound(hit.crit);
    if (damageWild(w, hit.amount, opts)) this.hooks.defeated(w);
  }

  launch(spell: SpellDef, x: number, y: number, z: number, yaw: number): void {
    const mesh = buildProjectileMesh(colorOf(spell));
    mesh.position.set(x, y, z);
    this.group.add(mesh);
    this.projectiles.push({ spell, mesh, x, y, z, dx: Math.sin(yaw), dz: Math.cos(yaw), travelled: 0 });
  }

  ring(spell: SpellDef, x: number, y: number, z: number, radius: number): void {
    this.effects.ring(x, y, z, radius, colorOf(spell));
  }

  burst(spell: SpellDef, x: number, y: number, z: number): void {
    this.effects.burst(x, y, z, colorOf(spell));
  }

  // ---------- Frame ----------

  /** `frozen`: menus and pause keep everything still but still draw. */
  update(dt: number, px: number, pz: number, targetable: boolean, frozen: boolean): void {
    const step = frozen ? 0 : dt;
    if (this.enabled && !frozen) {
      this.spawnTimer -= dt;
      const alive = this.wilds.filter((w) => w.mode !== 'morto').length;
      if (this.spawnTimer <= 0 && alive < MAX_WILDS) {
        this.spawnTimer = SPAWN_EVERY;
        this.trySpawn(px, pz);
      }
      this.updateProjectiles(dt);
    }

    for (const [id, v] of this.views) {
      const w = v.state;
      if (this.enabled && !frozen) {
        const r = stepWild(
          w,
          { px, pz, playerTargetable: targetable, safeX: this.safe.x, safeZ: this.safe.z, zones: this.zones, aggroMult: this.aggroMult, dt, rng: this.rng },
          this.ground,
        );
        if (r.died) this.hooks.defeated(w);
        if (r.windup) this.hooks.windup(w);
        if (r.bite) this.hooks.bite(w, r.bite);
        const far = Math.hypot(w.x - px, w.z - pz) > DESPAWN_DISTANCE && w.mode !== 'perseguir';
        if (far || (w.mode === 'morto' && w.deadT > FADE_TIME)) {
          this.removeWild(id);
          continue;
        }
      }
      this.updateView(v, step, Math.hypot(v.state.x - px, v.state.z - pz) > LOD_DISTANCE);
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
      p.mesh.position.set(p.x, p.y, p.z);
      p.mesh.rotation.y += dt * 8;
      const target = this.wilds.find(
        (w) => w.mode !== 'morto' && Math.hypot(w.x - p.x, w.z - p.z) < p.spell.radius + WILD_SPECIES[w.species].size * 0.7,
      );
      if (target) {
        this.hit(target, this.hooks.spellHit(p.spell, target), { effect: p.spell.effect, power: p.spell.power * 20, knock: p.spell.knock, fromX: p.x - p.dx, fromZ: p.z - p.dz });
        this.effects.burst(p.x, p.y, p.z, colorOf(p.spell), 0.8);
      }
      if (target || p.travelled > p.spell.range || groundY > p.y + 0.3) {
        if (!target) this.effects.burst(p.x, p.y, p.z, colorOf(p.spell), 0.5);
        this.group.remove(p.mesh);
        disposeTree(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateView(v: WildView, dt: number, far: boolean): void {
    const w = v.state;
    const def = WILD_SPECIES[w.species];
    const y = Math.max(this.ground.heightAt(w.x, w.z), this.ground.waterLevel - 0.3);
    v.model.root.position.set(w.x, y, w.z);
    v.model.root.rotation.y = w.facing;
    v.hitbox?.position.set(w.x, y + 0.08, w.z);
    if (w.mode === 'morto') {
      const t = Math.min(1, w.deadT / FADE_TIME);
      v.model.root.scale.setScalar(def.size * (1 - t));
      v.tag.classList.add('hidden');
    }
    v.model.animate(dt, {
      speedNorm: w.moved / def.speed,
      grounded: true,
      swimming: false,
      landed: false,
      windup: w.mode === 'preparar',
      far,
    });
    this.overlay.move(`wild-${w.id}`, w.x, y + 1.7 * def.size + 0.4, w.z);
    if (v.lastHp !== w.hp) {
      v.lastHp = w.hp;
      v.fill.style.width = `${((w.hp / w.maxHp) * 100).toFixed(1)}%`;
    }
    v.tag.classList.toggle('engaged', w.mode === 'perseguir' || w.mode === 'preparar' || w.hp < w.maxHp);
  }
}
