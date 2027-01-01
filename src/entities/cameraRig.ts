import { clamp, damp, wrapAngle } from '../core/math';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const PITCH_MIN = -0.25;
export const PITCH_MAX = 1.25;

/**
 * Third-person orbit camera, pure math. yaw 0 puts the camera on +z of the target looking towards -z.
 * pitch is the elevation of the camera above the target.
 */
export class CameraRig {
  yaw = 0;
  pitch = 0.32;
  distance = 7.5;
  minDistance = 3.5;
  maxDistance = 14;
  /** Height of the look-at point above the player's feet. */
  targetHeight = 1.3;
  /** Voo (fase 30, `cameraVoo.ts`): metros somados à distância, radianos somados à elevação e taxa do seguimento vertical. */
  distanciaExtra = 0;
  pitchExtra = 0;
  taxaVertical = 14;

  readonly target: Vec3 = { x: 0, y: 0, z: 0 };
  readonly position: Vec3 = { x: 0, y: 0, z: 0 };
  private initialised = false;

  /** dYaw > 0 turns the view to the right; dPitch > 0 looks further down. */
  rotate(dYaw: number, dPitch: number): void {
    this.yaw = wrapAngle(this.yaw - dYaw);
    this.pitch = clamp(this.pitch + dPitch, PITCH_MIN, PITCH_MAX);
  }

  zoom(delta: number): void {
    if (delta === 0) return;
    this.distance = clamp(this.distance * (1 + delta), this.minDistance, this.maxDistance);
  }

  /** Places the camera behind a model that looks along (sin facing, cos facing). */
  snapBehind(facing: number): void {
    this.yaw = wrapAngle(facing + Math.PI);
    this.initialised = false;
  }

  update(dt: number, px: number, py: number, pz: number, heightAt: (x: number, z: number) => number, waterLevel: number): void {
    const k = this.initialised ? damp(14, dt) : 1;
    const ky = this.initialised ? damp(this.taxaVertical, dt) : 1;
    this.initialised = true;
    this.target.x += (px - this.target.x) * k;
    this.target.y += (py + this.targetHeight - this.target.y) * ky;
    this.target.z += (pz - this.target.z) * k;

    const pitch = clamp(this.pitch + this.pitchExtra, PITCH_MIN, PITCH_MAX);
    const distance = this.distance + this.distanciaExtra;
    const cp = Math.cos(pitch);
    const cx = this.target.x + Math.sin(this.yaw) * cp * distance;
    const cz = this.target.z + Math.cos(this.yaw) * cp * distance;
    let cy = this.target.y + Math.sin(pitch) * distance;
    const minY = Math.max(heightAt(cx, cz), waterLevel) + 0.5;
    if (cy < minY) cy = minY;

    this.position.x = cx;
    this.position.y = cy;
    this.position.z = cz;
  }
}
