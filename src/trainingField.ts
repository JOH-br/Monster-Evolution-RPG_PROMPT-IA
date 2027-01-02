import * as THREE from 'three';
import { ELEMENTS, type ElementId } from './data/elements';
import type { SpellDef } from './data/spells';
import type { Hero } from './hero';
import { effectiveStats } from './systems/session';
import {
  COMBO_LABEL,
  COMBO_WINDOW,
  comboAction,
  comboStart,
  FALL_RADIUS,
  GROUND_IDS,
  GROUNDS,
  MEDAL_ICON,
  MEDAL_LABEL,
  medalFor,
  RING_TIME,
  ringsStart,
  ringsStep,
  rocksHit,
  rocksStart,
  RUNE_SYMBOLS,
  runesPress,
  runesStart,
  targetsShot,
  targetsStart,
  WAVE_EVERY,
  wavePush,
  type ComboState,
  type ComboStep,
  type GroundId,
  type RingsState,
  type RocksState,
  type RunesState,
  type TargetsState,
} from './systems/training';
import { el, textoDe } from './ui/dom';
import type { WorldOverlay } from './ui/worldOverlay';

import { t as tr, L } from './i18n';
export interface TrainingHooks {
  heightAt(x: number, z: number): number;
  overlay: WorldOverlay;
  sound(kind: 'tick' | 'good' | 'bad' | 'start'): void;
  /** A run ended with this score (the game gives the reward). `element`: most used element (magia). */
  finish(id: GroundId, score: number, element: ElementId | null): void;
}

/** Reach of the ground signs (press E to start). */
export const GROUND_REACH = 2.8;
const COUNTDOWN = 3;
const RUNE_SHOW = 0.6;

interface Run {
  id: GroundId;
  /** Countdown left, then time left. */
  prep: number;
  left: number;
  score: number;
  rocks?: RocksState;
  rings?: RingsState;
  runes?: RunesState;
  runeShowT?: number;
  targets?: TargetsState;
  combo?: ComboState;
  waveT?: number;
  elements: Partial<Record<ElementId, number>>;
}

const mat = (color: number, opts: Partial<THREE.MeshLambertMaterialParameters> = {}) => new THREE.MeshLambertMaterial({ color, ...opts });

/**
 * The six training grounds around the clearing: their signs and props, the run in progress
 * and its HUD. Rules live in systems/training; this only draws and routes input.
 */
export class TrainingField {
  readonly group = new THREE.Group();
  private readonly runGroup = new THREE.Group();
  private run: Run | null = null;
  private readonly hud: HTMLElement;
  private readonly pad: HTMLElement;
  private readonly rockGeo = new THREE.IcosahedronGeometry(0.55, 0);
  private readonly rockMat = mat(0x8d8a86, { flatShading: true });
  private readonly ringMesh: THREE.Mesh;
  private readonly fall: THREE.Group;
  private readonly targetMeshes: THREE.Mesh[] = [];
  private rockMeshes: THREE.Mesh[] = [];

  constructor(
    private readonly hooks: TrainingHooks,
    uiRoot: HTMLElement,
    private readonly onRune: (k: number) => void,
  ) {
    this.group.name = 'training-field';
    this.group.add(this.runGroup);
    for (const id of GROUND_IDS) this.buildSign(id);
    this.buildDummy();
    this.ringMesh = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.12, 8, 28), new THREE.MeshBasicMaterial({ color: 0xffd678 }));
    this.fall = this.buildFall();
    for (let i = 0; i < 3; i++) {
      const t = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.4, 6), mat(0x6b4a2c));
      post.position.y = -0.95;
      t.add(post);
      this.targetMeshes.push(t);
    }
    this.hud = el('div', { class: 'training-hud hidden', role: 'status', 'aria-live': 'polite' });
    this.pad = el(
      'div',
      { class: 'rune-pad hidden', role: 'group', 'aria-label': L('jogo.trainingField.fixo.runas') },
      ...RUNE_SYMBOLS.map((sym, k) =>
        el(
          'button',
          {
            type: 'button',
            class: 'rune-btn',
            'data-rune': String(k),
            onclick: (e: Event) => {
              (e.currentTarget as HTMLElement).blur();
              this.onRune(k);
            },
          },
          el('span', { class: 'ab-key' }, String(k + 1)),
          sym,
        ),
      ),
    );
    uiRoot.append(this.hud, this.pad);
  }

  get active(): GroundId | null {
    return this.run?.id ?? null;
  }

  /** The ground whose sign is within reach, if any. */
  nearGround(px: number, pz: number): GroundId | null {
    for (const id of GROUND_IDS) {
      const g = GROUNDS[id];
      if (Math.hypot(g.x - px, g.z - pz) < GROUND_REACH) return id;
    }
    return null;
  }

  /** Ground labels show only up close, so the clearing does not fill with text. */
  updateLabels(px: number, pz: number): void {
    for (const id of GROUND_IDS) {
      const g = GROUNDS[id];
      const key = `ground-${id}`;
      const near = Math.hypot(g.x - px, g.z - pz) < 12;
      if (near && !this.hooks.overlay.has(key)) {
        this.hooks.overlay.set(
          key,
          el(
            'div',
            { class: 'npc-tag ground-tag' },
            el(
              'strong',
              {},
              textoDe(() => `${g.icon} ${g.name}`),
            ),
            el(
              'span',
              {},
              textoDe(() => tr('jogo.trainingField.updateLabels.treino', { trains: g.trains })),
            ),
          ),
          20,
        );
      } else if (!near && this.hooks.overlay.has(key)) {
        this.hooks.overlay.remove(key);
      }
      if (near) this.hooks.overlay.move(key, g.x, this.hooks.heightAt(g.x, g.z) + 2.6, g.z);
    }
  }

  start(id: GroundId, seed: number): void {
    const g = GROUNDS[id];
    const run: Run = { id, prep: COUNTDOWN, left: g.duration, score: 0, elements: {} };
    if (id === 'forca') run.rocks = rocksStart(seed, g.x, g.z);
    if (id === 'agilidade') run.rings = ringsStart(seed, g.x, g.z);
    if (id === 'mente') {
      run.runes = runesStart(seed);
      run.runeShowT = 0;
    }
    if (id === 'magia') run.targets = targetsStart(seed, g.x, g.z);
    if (id === 'habilidade') run.combo = comboStart(seed);
    if (id === 'defesa') run.waveT = WAVE_EVERY;
    this.run = run;
    this.syncProps();
    this.hud.classList.remove('hidden');
    this.pad.classList.toggle('hidden', id !== 'mente');
    this.hooks.sound('start');
    this.renderHud();
  }

  /** Leaves the run without a reward (pause, faint, walking away). */
  cancel(): void {
    if (!this.run) return;
    this.run = null;
    this.clearProps();
    this.hud.classList.add('hidden');
    this.pad.classList.add('hidden');
  }

  private end(): void {
    const r = this.run;
    if (!r) return;
    const top = (Object.entries(r.elements) as Array<[ElementId, number]>).sort((a, b) => b[1] - a[1])[0];
    this.cancel();
    this.hooks.finish(r.id, r.score, top ? top[0] : null);
  }

  update(dt: number, h: Hero): void {
    const r = this.run;
    if (!r) return;
    const g = GROUNDS[r.id];
    const p = h.body;
    if (Math.hypot(p.x - g.x, p.z - g.z) > 26) {
      this.cancel();
      return;
    }
    if (r.prep > 0) {
      const before = Math.ceil(r.prep);
      r.prep -= dt;
      if (Math.ceil(r.prep) !== before && r.prep > 0) this.hooks.sound('tick');
      if (r.prep <= 0) this.hooks.sound('start');
      this.renderHud();
      this.animateProps(dt);
      return;
    }
    r.left -= dt;
    switch (r.id) {
      case 'defesa': {
        const inside = Math.hypot(p.x - g.x, p.z - g.z) < FALL_RADIUS;
        if (inside) r.score += dt;
        r.waveT = (r.waveT ?? WAVE_EVERY) - dt;
        if (r.waveT <= 0) {
          r.waveT = WAVE_EVERY;
          if (inside) {
            const s = h.requireSession();
            const dx = p.x - g.x || 0.01;
            const dz = p.z - g.z || 0.01;
            p.dash(dx, dz, wavePush(effectiveStats(s).defesa) / 0.25, 0.25);
            this.hooks.sound('bad');
          }
        }
        break;
      }
      case 'agilidade': {
        if (r.rings && ringsStep(r.rings, dt, p.x, p.z, g.x, g.z)) {
          r.score = r.rings.passed;
          this.hooks.sound('good');
        }
        break;
      }
      case 'mente': {
        const st = r.runes!;
        if (st.phase === 'show') {
          r.runeShowT = (r.runeShowT ?? 0) + dt;
          if (r.runeShowT > (st.seq.length + 1) * RUNE_SHOW) {
            st.phase = 'input';
            r.runeShowT = 0;
          }
        }
        if (st.phase === 'over' || st.round >= 8) r.left = 0;
        break;
      }
      case 'habilidade':
        if (r.combo) r.combo.since += dt;
        break;
      default:
        break;
    }
    this.animateProps(dt);
    this.renderHud();
    if (r.left <= 0) this.end();
  }

  /** Attacks, actives and dodges, for the rocks and the dummy. */
  onAction(h: Hero, kind: ComboStep): void {
    const r = this.run;
    if (!r || r.prep > 0) return;
    const g = GROUNDS[r.id];
    const p = h.body;
    if (r.id === 'forca' && kind === 'atacar' && r.rocks) {
      const broken = rocksHit(r.rocks, p.x, p.z, p.facing, 2.7, g.x, g.z);
      if (broken) {
        r.score += broken;
        this.hooks.sound('good');
        this.hooks.overlay.float(`+${broken}`, 'float-good', p.x, p.y + 2, p.z, 0.6);
      }
      this.syncProps();
    }
    if (r.id === 'habilidade' && r.combo && Math.hypot(p.x - g.x, p.z - g.z) < 4) {
      const res = comboAction(r.combo, kind);
      if (res === 'combo') {
        r.score = r.combo.done;
        this.hooks.sound('good');
        this.hooks.overlay.float(tr('jogo.trainingField.onAction.combo'), 'float-combo', g.x, this.hooks.heightAt(g.x, g.z) + 2.4, g.z, 0.8);
      } else if (res === 'reset') this.hooks.sound('bad');
    }
  }

  /** A projectile skill was fired: it may hit an elemental target. */
  onSpell(h: Hero, spell: SpellDef, yaw: number): void {
    const r = this.run;
    if (!r || r.prep > 0 || r.id !== 'magia' || !r.targets) return;
    const g = GROUNDS[r.id];
    const shot = targetsShot(r.targets, h.body.x, h.body.z, yaw, spell.range, spell.element, g.x, g.z);
    if (spell.element) r.elements[spell.element] = (r.elements[spell.element] ?? 0) + 1;
    if (!shot) return;
    r.score += shot.points;
    this.hooks.sound(shot.points > 0 ? 'good' : 'bad');
    this.hooks.overlay.float(
      shot.points ? `+${shot.points}` : tr('jogo.trainingField.onSpell.fraco'),
      shot.points ? 'float-good' : 'float-bad',
      h.body.x,
      h.body.y + 2,
      h.body.z,
      0.6,
    );
    this.syncProps();
  }

  /** Rune k (0..3) pressed. */
  pressRune(k: number): void {
    const r = this.run;
    if (!r?.runes || r.prep > 0) return;
    const res = runesPress(r.runes, k);
    if (res === 'round') {
      r.score = r.runes.round;
      r.runeShowT = 0;
      this.hooks.sound('good');
    } else if (res === 'wrong') this.hooks.sound('bad');
    else if (res === 'ok') this.hooks.sound('tick');
    this.renderHud();
  }

  debug(): Record<string, unknown> | null {
    const r = this.run;
    if (!r) return null;
    return {
      id: r.id,
      prep: r.prep,
      left: r.left,
      score: r.score,
      ring: r.rings?.ring ?? null,
      rocks: r.rocks?.rocks.map((x) => ({ x: x.x, z: x.z, hp: x.hp })) ?? null,
      runes: r.runes ? { seq: r.runes.seq, phase: r.runes.phase, typed: r.runes.typed, round: r.runes.round } : null,
      targets: r.targets?.targets ?? null,
      combo: r.combo ? { seq: r.combo.seq, step: r.combo.step } : null,
    };
  }

  // ---------- Drawing ----------

  private renderHud(): void {
    const r = this.run;
    if (!r) return;
    const g = GROUNDS[r.id];
    const medal = medalFor(r.id, r.score);
    const nextAt = g.medals[medal] as number | undefined;
    const score = r.id === 'defesa' ? Math.floor(r.score) : r.score;
    const parts: Array<HTMLElement | string> = [
      el(
        'strong',
        {},
        textoDe(() => `${g.icon} ${g.name}`),
      ),
      r.prep > 0
        ? el('span', { class: 'tr-count' }, tr('jogo.trainingField.renderHud.comeca', { n: Math.ceil(r.prep) }))
        : el('span', {}, `${Math.max(0, Math.ceil(r.left))} s`),
      el('span', { 'data-score': String(score) }, `${score} ${g.unit}`),
      el(
        'span',
        {},
        `${MEDAL_ICON[medal]} ${MEDAL_LABEL[medal]}${nextAt !== undefined ? tr('jogo.trainingField.renderHud.em', { valor: MEDAL_LABEL[medal + 1], nextAt }) : ''}`,
      ),
      el('small', { class: 'tr-how' }, g.howTo),
    ];
    if (r.combo && r.prep <= 0) {
      parts.push(
        el(
          'span',
          { class: 'tr-combo' },
          ...r.combo.seq.map((st, i) => el('b', { class: i < r.combo!.step ? 'done' : '' }, COMBO_LABEL[st])),
          el('small', {}, tr('jogo.trainingField.renderHud.cada_passo_s', { COMBO_WINDOW })),
        ),
      );
    }
    if (r.runes && r.prep <= 0) {
      const st = r.runes;
      const showing = st.phase === 'show' ? Math.floor((r.runeShowT ?? 0) / RUNE_SHOW) : -1;
      parts.push(
        el(
          'span',
          { class: 'tr-runes', 'data-phase': st.phase },
          st.phase === 'show'
            ? tr('jogo.trainingField.renderHud.memorize', { lista: st.seq.map((k, i) => (i <= showing ? RUNE_SYMBOLS[k] : '·')).join(' ') })
            : st.phase === 'input'
              ? tr('jogo.trainingField.renderHud.sua_vez', { lista: st.seq.map((_, i) => (i < st.typed ? '✓' : '?')).join(' ') })
              : tr('jogo.trainingField.renderHud.errou_sequencia'),
        ),
      );
    }
    this.hud.replaceChildren(...parts);
  }

  private buildSign(id: GroundId): void {
    const g = GROUNDS[id];
    const y = this.hooks.heightAt(g.x, g.z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.6, 6), mat(0x6b4a2c));
    post.position.set(g.x, y + 0.8, g.z);
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.08), mat(0xc9a26b));
    board.position.set(0, 0.55, 0);
    post.add(board);
    const mark = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.3, 32),
      new THREE.MeshBasicMaterial({ color: 0xffd678, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    );
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(g.x, y + 0.04, g.z);
    post.castShadow = true;
    post.name = `ground-${id}`;
    this.group.add(post, mark);
  }

  private buildDummy(): void {
    const g = GROUNDS.habilidade;
    const y = this.hooks.heightAt(g.x, g.z);
    const dummy = new THREE.Group();
    const bodyM = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 1.2, 10), mat(0xc2a174));
    bodyM.position.y = 0.6;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), mat(0xd8c08f));
    head.position.y = 1.45;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.3, 6), mat(0x6b4a2c));
    arm.rotation.z = Math.PI / 2;
    arm.position.y = 1;
    dummy.add(bodyM, head, arm);
    dummy.position.set(g.x + 1.8, y, g.z);
    dummy.traverse((o) => (o.castShadow = true));
    this.group.add(dummy);
  }

  private buildFall(): THREE.Group {
    const g = new THREE.Group();
    const water = new THREE.MeshBasicMaterial({ color: 0x7fc8ff, transparent: true, opacity: 0.35, depthWrite: false });
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 6, 16, 1, true), water);
    column.position.y = 3;
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(FALL_RADIUS, 32),
      new THREE.MeshBasicMaterial({ color: 0x5fb8ff, transparent: true, opacity: 0.3, depthWrite: false }),
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.05;
    g.add(column, pool);
    return g;
  }

  private clearProps(): void {
    this.runGroup.clear();
    this.rockMeshes = [];
  }

  /** Puts the props of the run in place (rocks, ring, waterfall, targets). */
  private syncProps(): void {
    const r = this.run;
    this.clearProps();
    if (!r) return;
    const g = GROUNDS[r.id];
    const hy = (x: number, z: number) => this.hooks.heightAt(x, z);
    if (r.rocks) {
      for (const rock of r.rocks.rocks) {
        const m = new THREE.Mesh(this.rockGeo, this.rockMat);
        m.position.set(rock.x, hy(rock.x, rock.z) + 0.35, rock.z);
        m.scale.setScalar(0.7 + rock.hp * 0.2);
        m.rotation.set(rock.id, rock.id * 1.7, 0);
        m.castShadow = true;
        this.runGroup.add(m);
        this.rockMeshes.push(m);
      }
    }
    if (r.id === 'defesa') {
      this.fall.position.set(g.x, hy(g.x, g.z), g.z);
      this.runGroup.add(this.fall);
    }
    if (r.rings) this.runGroup.add(this.ringMesh);
    if (r.targets) {
      r.targets.targets.forEach((t, i) => {
        const m = this.targetMeshes[i];
        (m.material as THREE.MeshBasicMaterial).color.set(ELEMENTS[t.element].color);
        m.position.set(t.x, hy(t.x, t.z) + 1.6, t.z);
        this.runGroup.add(m);
      });
    }
  }

  private animateProps(dt: number): void {
    const r = this.run;
    if (!r) return;
    if (r.rings) {
      const ring = r.rings.ring;
      this.ringMesh.position.set(ring.x, this.hooks.heightAt(ring.x, ring.z) + 1.3, ring.z);
      this.ringMesh.rotation.y += dt * 1.5;
      this.ringMesh.scale.setScalar(0.6 + 0.4 * Math.max(0, r.rings.t / RING_TIME));
    }
    for (const t of this.targetMeshes) t.rotation.y += dt;
  }
}
