import { clamp, damp, lerpAngle } from '../core/math';
import type { BaseMods } from '../data/body';
import { FLIGHT, estaVoando, passoVoo, vooInicial, type EventoVoo, type VooEstado } from '../systems/flight';

export interface MoveInput {
  /** Strafe: -1 left, +1 right. */
  x: number;
  /** Forward: +1 away from the camera, -1 towards it. */
  y: number;
  sprint: boolean;
  jump: boolean;
  /** Botão de voo segurado (fase 30): a partir de 0,25 s no ar, decola. */
  fly?: boolean;
}

export interface Ground {
  heightAt(x: number, z: number): number;
  readonly waterLevel: number;
  /** Movement is clamped to |x|, |z| <= limit. */
  readonly limit: number;
}

export type Collider = (x: number, z: number, radius: number) => { x: number; z: number };

/** Deeper than this the monster swims instead of walking on the bottom. */
export const SWIM_DEPTH = 0.7;
/** Rise over run the monster can climb. */
export const MAX_SLOPE = 1.5;

/**
 * Kinematic body of the player monster. Pure logic: no rendering.
 * Camera yaw convention: yaw 0 looks towards -z, and forward on screen is (-sin yaw, -cos yaw).
 */
export class PlayerBody {
  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  /** Model yaw: the monster looks along (sin facing, cos facing). */
  facing = Math.PI;
  grounded = true;
  inWater = false;
  /** Events of the last update, for sound and animation. */
  jumped = false;
  landed = false;
  /** Voo (fase 30): estado da máquina de voo e fôlego. O jogo liga `flightAllowed` e `flightCapacity` a cada quadro. */
  flight: VooEstado = vooInicial();
  flightAllowed = false;
  flightCapacity: number = FLIGHT.folegoBase;
  /** Ar subindo na posição (m/s), vindo do vento da região (fase 31). Definido pelo jogo antes de cada passo. */
  subidaVento = 0;
  /** Subida da corrente de um pilar de vento (m/s, `systems/correntes`). Definida pelo jogo antes de cada passo. */
  correnteSubida = 0;
  /** Há ameaça por perto: a corrente ainda sobe, mas gasta fôlego. Definido pelo jogo. */
  emCombate = false;
  /** Eventos de voo do último passo (decolou, batida, planou, pousou...), para som, efeitos e HUD. */
  vooEventos: EventoVoo[] = [];
  /** Velocidade vertical (m/s) no último toque no chão; acima de -2,5 m/s foi um pouso suave. */
  impactoVz = 0;
  /** Height above the ground at the last update (m). */
  altitude = 0;

  readonly radius = 0.6;
  walkSpeed = 6;
  sprintMultiplier = 1.7;
  swimMultiplier = 0.55;
  jumpSpeed = 8.5;
  gravity = 24;
  /** Rise over run this body can climb (Lesma climbs more). */
  maxSlope = MAX_SLOPE;
  /** Nuvem floats over water instead of swimming. */
  waterWalk = false;
  /** Dodge dash: a fixed velocity for a short time (phase 9). */
  private dashT = 0;
  private dashX = 0;
  private dashZ = 0;

  /** Starts a dash along (dx, dz) at `speed` for `time` seconds. */
  dash(dx: number, dz: number, speed: number, time: number): void {
    const d = Math.hypot(dx, dz) || 1;
    this.dashX = (dx / d) * speed;
    this.dashZ = (dz / d) * speed;
    this.dashT = time;
  }

  get dashing(): boolean {
    return this.dashT > 0;
  }

  /** Movement traits of the monster's base (phase 7). The base walk speed is set by the game. */
  applyBase(mods: BaseMods): void {
    this.sprintMultiplier = mods.sprint;
    this.swimMultiplier = mods.swim;
    this.maxSlope = mods.maxSlope;
    this.waterWalk = mods.waterWalk;
  }

  /** Horizontal speed in m/s. */
  get speed(): number {
    return Math.hypot(this.vx, this.vz);
  }

  placeAt(x: number, z: number, ground: Ground, facing = Math.PI): void {
    this.x = x;
    this.z = z;
    this.y = Math.max(ground.heightAt(x, z), this.waterWalk ? ground.waterLevel : ground.waterLevel - SWIM_DEPTH);
    this.vx = this.vy = this.vz = 0;
    this.flight = vooInicial(this.flightCapacity);
    this.facing = facing;
    this.grounded = true;
    this.inWater = !this.waterWalk && ground.heightAt(x, z) < ground.waterLevel - SWIM_DEPTH;
  }

  update(dt: number, input: MoveInput, cameraYaw: number, ground: Ground, collide?: Collider): void {
    this.jumped = false;
    this.landed = false;

    let mx = input.x;
    let my = input.y;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    const sin = Math.sin(cameraYaw);
    const cos = Math.cos(cameraYaw);
    const dirX = -sin * my + cos * mx;
    const dirZ = -cos * my - sin * mx;

    const voando = estaVoando(this.flight.estado);
    const speed = voando ? FLIGHT.horizontal : this.walkSpeed * (input.sprint ? this.sprintMultiplier : 1) * (this.inWater ? this.swimMultiplier : 1);
    if (this.dashT > 0) {
      this.dashT -= dt;
      this.vx = this.dashX;
      this.vz = this.dashZ;
    } else {
      const k = damp(this.grounded || this.inWater ? 12 : 3, dt);
      this.vx += (dirX * speed - this.vx) * k;
      this.vz += (dirZ * speed - this.vz) * k;
    }

    this.moveHorizontally(dt, ground, collide);

    if (len > 0.05 && this.speed > 0.3) {
      this.facing = lerpAngle(this.facing, Math.atan2(this.vx, this.vz), damp(10, dt));
    }

    const terrain = ground.heightAt(this.x, this.z);
    const swimFloor = ground.waterLevel - SWIM_DEPTH;
    const floor = this.waterWalk ? Math.max(terrain, ground.waterLevel) : Math.max(terrain, swimFloor);
    this.inWater = !this.waterWalk && terrain < swimFloor;
    this.altitude = this.y - terrain;

    const voo = passoVoo(
      this.flight,
      {
        noChao: this.grounded,
        segurando: !!input.fly,
        podeVoar: this.flightAllowed && !this.inWater,
        altura: this.altitude,
        corrente: this.correnteSubida,
        emCombate: this.emCombate,
      },
      dt,
      this.flightCapacity,
      this.subidaVento,
    );
    this.flight = voo.voo;
    this.vooEventos = voo.eventos;
    // No ar, a velocidade horizontal não passa de 8 m/s (a corrida no chão não sobra para o voo).
    if (estaVoando(this.flight.estado) && this.speed > FLIGHT.horizontal) {
      const k = FLIGHT.horizontal / this.speed;
      this.vx *= k;
      this.vz *= k;
    }

    if (input.jump && this.grounded && !this.inWater) {
      this.vy = this.jumpSpeed;
      this.grounded = false;
      this.jumped = true;
    }

    if (voo.vz !== null) this.vy = voo.vz;
    else this.vy -= this.gravity * dt;
    this.y += this.vy * dt;

    if (this.y <= floor) {
      if (!this.grounded) this.impactoVz = this.vy;
      this.landed = !this.grounded && this.vy < -4;
      this.y = floor;
      this.vy = 0;
      this.grounded = true;
    } else if (this.grounded && this.vy <= 0 && this.y - floor < 0.6) {
      // Follow the ground down slopes instead of hopping off every bump.
      this.y = floor;
      this.vy = 0;
    } else {
      this.grounded = false;
    }
  }

  private moveHorizontally(dt: number, ground: Ground, collide?: Collider): void {
    const hNow = ground.heightAt(this.x, this.z);
    const candidates: Array<[number, number]> = [
      [this.x + this.vx * dt, this.z + this.vz * dt],
      [this.x + this.vx * dt, this.z],
      [this.x, this.z + this.vz * dt],
    ];
    for (const [cx, cz] of candidates) {
      const step = Math.hypot(cx - this.x, cz - this.z);
      if (step < 1e-6) continue;
      const hNext = ground.heightAt(cx, cz);
      const tooSteep = hNext > ground.waterLevel - SWIM_DEPTH && (hNext - hNow) / step > this.maxSlope && this.grounded;
      if (tooSteep) continue;
      let nx = cx;
      let nz = cz;
      if (collide) ({ x: nx, z: nz } = collide(nx, nz, this.radius));
      this.x = clamp(nx, -ground.limit, ground.limit);
      this.z = clamp(nz, -ground.limit, ground.limit);
      return;
    }
    // Blocked: a wall of rock. Kill the velocity into it.
    this.vx *= 0.2;
    this.vz *= 0.2;
  }
}
