import { clamp } from './math';

export interface LegSolution {
  /** Angle of the upper bone from straight down, positive = forward (radians). */
  hip: number;
  /** Angle of the lower bone from straight down, in the same frame. */
  knee: number;
  kneeY: number;
  kneeZ: number;
  /** Where the foot really ends up (the target, or as close as the bones reach). */
  footY: number;
  footZ: number;
}

/**
 * Two-bone IK in the leg's own plane (z forward, y up), law of cosines.
 * `kneeForward` bends like a person (knee in front); false bends like a hind leg (knee behind).
 */
export function solveLeg(hipY: number, hipZ: number, targetY: number, targetZ: number, upper: number, lower: number, kneeForward = true): LegSolution {
  const dz = targetZ - hipZ;
  const dy = targetY - hipY;
  const reach = upper + lower - 1e-4;
  const dist = clamp(Math.hypot(dz, dy), Math.abs(upper - lower) + 1e-4, reach);
  const toTarget = Math.atan2(dz, -dy);
  const cosA = clamp((upper * upper + dist * dist - lower * lower) / (2 * upper * dist), -1, 1);
  const a = Math.acos(cosA);
  const hip = toTarget + (kneeForward ? a : -a);
  const kneeZ = hipZ + Math.sin(hip) * upper;
  const kneeY = hipY - Math.cos(hip) * upper;
  const endZ = hipZ + Math.sin(toTarget) * dist;
  const endY = hipY - Math.cos(toTarget) * dist;
  const knee = Math.atan2(endZ - kneeZ, -(endY - kneeY));
  return { hip, knee, kneeY, kneeZ, footY: endY, footZ: endZ };
}

/**
 * Foot target of a walking leg: swings forward in the air, then pushes back on the ground.
 * `phase` in radians; `stride` is the half length of a step and `lift` the step height.
 */
export function gaitTarget(phase: number, stride: number, lift: number): { z: number; y: number } {
  const s = Math.sin(phase);
  const swing = Math.cos(phase) > 0;
  return { z: s * stride, y: swing ? Math.cos(phase) * lift : 0 };
}

/**
 * Pé de passo sem deslize (fase 27). A fase vai de 0 a 2π: na metade de 0 a π o pé sobe e vai para a frente;
 * na outra metade ele está no chão e anda para trás a uma velocidade constante. `curso` é o caminho
 * (m) de uma meia volta de chão. Se a velocidade do corpo for `curso * ω / π`, o pé no chão fica parado no mundo.
 */
export function pePlano(fase: number, curso: number, altura: number): { z: number; y: number } {
  const tau = Math.PI * 2;
  const f = ((fase % tau) + tau) % tau;
  if (f < Math.PI) return { z: (-curso / 2) * Math.cos(f), y: Math.sin(f) * altura };
  return { z: curso / 2 - (curso * (f - Math.PI)) / Math.PI, y: 0 };
}
