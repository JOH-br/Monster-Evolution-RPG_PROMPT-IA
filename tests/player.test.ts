import { describe, expect, it } from 'vitest';
import { PlayerBody, SWIM_DEPTH, type Ground, type MoveInput } from '../src/entities/player';
import { CameraRig, PITCH_MAX, PITCH_MIN } from '../src/entities/cameraRig';

const flat: Ground = { heightAt: () => 0, waterLevel: -10, limit: 50 };
const idle: MoveInput = { x: 0, y: 0, sprint: false, jump: false };
const forward: MoveInput = { x: 0, y: 1, sprint: false, jump: false };

function run(p: PlayerBody, input: MoveInput, seconds: number, yaw = 0, ground = flat): void {
  for (let t = 0; t < seconds; t += 1 / 60) p.update(1 / 60, input, yaw, ground);
}

describe('player movement', () => {
  it('moves away from the camera with forward input', () => {
    const p = new PlayerBody();
    p.placeAt(0, 0, flat);
    run(p, forward, 1);
    expect(p.z).toBeLessThan(-4);
    expect(Math.abs(p.x)).toBeLessThan(1e-6);
  });

  it('moves relative to the camera yaw', () => {
    const p = new PlayerBody();
    p.placeAt(0, 0, flat);
    run(p, forward, 1, Math.PI / 2);
    expect(p.x).toBeLessThan(-4);
    expect(Math.abs(p.z)).toBeLessThan(1e-6);
  });

  it('strafes right with x input', () => {
    const p = new PlayerBody();
    p.placeAt(0, 0, flat);
    run(p, { ...idle, x: 1 }, 1);
    expect(p.x).toBeGreaterThan(4);
  });

  it('sprints faster than it walks and turns to face the movement', () => {
    const walk = new PlayerBody();
    const sprint = new PlayerBody();
    walk.placeAt(0, 0, flat);
    sprint.placeAt(0, 0, flat);
    run(walk, forward, 1);
    run(sprint, { ...forward, sprint: true }, 1);
    expect(Math.abs(sprint.z)).toBeGreaterThan(Math.abs(walk.z) * 1.5);
    expect(Math.abs(Math.abs(walk.facing) - Math.PI)).toBeLessThan(0.05);
  });

  it('does not exceed the world limit', () => {
    const p = new PlayerBody();
    p.placeAt(0, 0, flat);
    run(p, { ...forward, sprint: true }, 10);
    expect(p.z).toBe(-flat.limit);
  });

  it('jumps and lands', () => {
    const p = new PlayerBody();
    p.placeAt(0, 0, flat);
    p.update(1 / 60, { ...idle, jump: true }, 0, flat);
    expect(p.jumped).toBe(true);
    let peak = 0;
    let landed = false;
    for (let i = 0; i < 120; i++) {
      p.update(1 / 60, idle, 0, flat);
      peak = Math.max(peak, p.y);
      landed ||= p.landed;
    }
    expect(peak).toBeGreaterThan(1);
    expect(landed).toBe(true);
    expect(p.y).toBe(0);
    expect(p.grounded).toBe(true);
  });

  it('swims at the surface of deep water and cannot jump there', () => {
    const lake: Ground = { heightAt: () => -5, waterLevel: 0, limit: 50 };
    const p = new PlayerBody();
    p.placeAt(0, 0, lake);
    p.update(1 / 60, { ...idle, jump: true }, 0, lake);
    expect(p.inWater).toBe(true);
    expect(p.jumped).toBe(false);
    expect(p.y).toBeCloseTo(-SWIM_DEPTH, 5);
  });

  it('is stopped by a cliff', () => {
    const cliff: Ground = { heightAt: (_x, z) => (z < -2 ? 20 : 0), waterLevel: -10, limit: 50 };
    const p = new PlayerBody();
    p.placeAt(0, 0, cliff);
    run(p, forward, 2, 0, cliff);
    expect(p.z).toBeGreaterThan(-2.1);
  });

  it('walks around obstacles through the collider', () => {
    const p = new PlayerBody();
    p.placeAt(0, 0, flat);
    const wall = (x: number, z: number) => ({ x, z: Math.max(z, -3) });
    for (let i = 0; i < 120; i++) p.update(1 / 60, forward, 0, flat, wall);
    expect(p.z).toBe(-3);
  });
});

describe('camera rig', () => {
  it('sits behind the target on +z at yaw 0', () => {
    const rig = new CameraRig();
    rig.update(1 / 60, 0, 0, 0, () => 0, -10);
    expect(rig.position.z).toBeGreaterThan(5);
    expect(Math.abs(rig.position.x)).toBeLessThan(1e-9);
    expect(rig.position.y).toBeGreaterThan(rig.target.y);
  });

  it('snaps behind a facing direction', () => {
    const rig = new CameraRig();
    rig.snapBehind(Math.PI / 2); // monster looks towards +x
    rig.update(1 / 60, 0, 0, 0, () => 0, -10);
    expect(rig.position.x).toBeLessThan(-5);
  });

  it('never goes below the ground or the water', () => {
    const rig = new CameraRig();
    rig.rotate(0, -10);
    expect(rig.pitch).toBe(PITCH_MIN);
    rig.update(1 / 60, 0, 0, 0, () => 3, -10);
    expect(rig.position.y).toBeGreaterThanOrEqual(3.5);
    rig.rotate(0, 10);
    expect(rig.pitch).toBe(PITCH_MAX);
  });

  it('turning right moves the camera so forward points to +x', () => {
    const rig = new CameraRig();
    rig.rotate(Math.PI / 2, 0);
    const p = new PlayerBody();
    p.placeAt(0, 0, flat);
    run(p, forward, 1, rig.yaw);
    expect(p.x).toBeGreaterThan(4);
  });

  it('zoom stays within limits', () => {
    const rig = new CameraRig();
    for (let i = 0; i < 50; i++) rig.zoom(0.2);
    expect(rig.distance).toBe(rig.maxDistance);
    for (let i = 0; i < 50; i++) rig.zoom(-0.2);
    expect(rig.distance).toBe(rig.minDistance);
  });
});
