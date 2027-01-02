import type * as THREE from 'three';
import type { SpellDef } from './data/spells';
import type { DownState } from './systems/coop';
import type { SkillMods } from './systems/skills';
import type { WildState } from './systems/wild';
import { CameraRig } from './entities/cameraRig';
import { PlayerBody } from './entities/player';
import { SculptCreature } from './render/sculpt/sculptCreature';
import type { SlotId } from './systems/save';
import type { Session } from './systems/session';
import type { Condition } from './systems/survival';

/**
 * One player in the world: its monster (session), body, camera, model and combat state.
 * Player 1 always exists; player 2 joins in local co-op.
 */
export class Hero {
  readonly body = new PlayerBody();
  readonly rig = new CameraRig();
  readonly model = new SculptCreature(undefined, { outline: true, role: 'player' });
  session: Session | null = null;
  /** Save slot this monster came from (and goes back to). */
  slot: SlotId = 1;
  /** The four actives on the action bar (null = empty slot). */
  spells: Array<SpellDef | null> = [];
  /** Passives and keystones, refreshed with the action bar. */
  mods: SkillMods | null = null;
  /** Cache key of the action bar (skills, parts, affinity). */
  skillKey = '';
  /** Dodge cooldown left (s). */
  dodgeCd = 0;
  /** Camera shake left (0..1), phase 15. */
  shake = 0;
  /** The lock came from a held key (hold-to-lock option). */
  lockHeld = false;
  /** Lock-on target. */
  lock: WildState | null = null;
  /** Self buffs from skills (seconds left) and the aura's damage tick. */
  casco = 0;
  aura = 0;
  auraTick = 0;
  auraPower = 0;
  auraRadius = 0;
  resting = false;
  conditions: Condition[] = [];
  stageScale = 1;
  stepDistance = 0;
  wasInWater = false;
  /** Voo (fase 30): por que o voo está proibido agora (texto do aviso), ou null. */
  vooMotivo: string | null = null;
  /** Voo (fase 30): vento do voo para o som (0 a 1), pela velocidade no ar. O sistema de som lê daqui. */
  ventoDoVoo = 0;
  /** Seconds of invulnerability left (dodge, revive). */
  invuln = 0;
  /** Co-op (phase 13): the gamepad driving a guest (P1 uses the keyboard, the mouse and any free pad). */
  pad: number | null = null;
  /** Co-op: downed and waiting for a partner. */
  readonly downState: DownState = { down: 0, revive: 0 };
  /** Co-op: the split-screen camera of a guest (P1 uses the renderer's). */
  camera: THREE.PerspectiveCamera | null = null;
  /** False for a sandbox stand-in guest: nothing is written back. */
  saves = true;
  /** Movement and look read from the guest's pad this frame. */
  input = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, sprint: false, jump: false, fly: false };
  /** LAN (phase 14): this player is on another device; it moves there and sends where it is. */
  remote = false;
  /** Counts host-side teleports (faint, debug): the remote device snaps to the host's spot when it changes. */
  warp = 0;

  constructor(readonly index: number) {
    this.model.root.name = index === 0 ? 'player-monster' : `player-monster-${index + 1}`;
  }

  /** "J2" for player 2, and so on. */
  get tag(): string {
    return `J${this.index + 1}`;
  }

  get monster() {
    return this.session?.monster ?? null;
  }

  requireSession(): Session {
    if (!this.session) throw new Error('Sem partida em andamento');
    return this.session;
  }
}
