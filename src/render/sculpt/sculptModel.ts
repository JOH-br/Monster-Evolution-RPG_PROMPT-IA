/**
 * Sculpted monster (phase 16): one SkinnedMesh per monster, built from the
 * recipe's soft primitives + tubes, shaded with a toon ramp, a rim light, a
 * triplanar skin pattern with bump, and painted eyes. Phase 17 swaps it into the game.
 */
import * as THREE from 'three';
import type { Genome } from '../../data/body';
import { appendMesh, emptyMesh, sculpt, triCount, tube, type MeshData, type V3 } from './field';
import { recipe, type BoneSpec, type SculptSpec } from './recipes';
import { eyeTexture, patternTexture } from './textures';

/** Mesher resolution per detail level (art bible budget: ~10k triangles on Alto, ~3k on phones). */
export const SCULPT_RES = { alto: 56, medio: 44, baixo: 32, longe: 20 } as const;
export type SculptDetail = keyof typeof SCULPT_RES;

let ramp: THREE.DataTexture | null = null;
/** Three-step toon ramp with a soft shadow band. */
export function sculptRamp(): THREE.DataTexture {
  if (ramp) return ramp;
  const steps = [70, 70, 150, 150, 215, 255, 255, 255];
  const data = new Uint8Array(steps.length * 4);
  steps.forEach((v, i) => data.set([v, v, v, 255], i * 4));
  ramp = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.needsUpdate = true;
  return ramp;
}

export interface SkinLook {
  pattern: THREE.Texture;
  /** World units per pattern tile. */
  patternScale: number;
  /** Multiplier applied where the pattern marks (darker, tinted by the accent). */
  patternTint: THREE.Color;
  bump: number;
  /** 0 = triplanar; 1 = projected from the side along the body (stripes wrap around it). */
  mode: number;
  rim: THREE.Color;
  rimStrength: number;
  glow: THREE.Color;
}

/** MeshToonMaterial + pattern, bump, rim and glow injected into its shaders. */
export function skinMaterial(look: SkinLook): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: sculptRamp() });
  const uniforms = {
    uPattern: { value: look.pattern },
    uPatScale: { value: 1 / look.patternScale },
    uPatTint: { value: look.patternTint },
    uBump: { value: look.bump },
    uMode: { value: look.mode },
    uRim: { value: look.rim },
    uRimStrength: { value: look.rimStrength },
    uGlow: { value: look.glow },
    uFlash: { value: 0 },
  };
  mat.userData.uniforms = uniforms;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float aMask;
attribute float aGlow;
varying vec3 vObjPos;
varying vec3 vObjN;
varying float vMask;
varying float vGlow;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vObjPos = position; vObjN = normal; vMask = aMask; vGlow = aGlow;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uPattern;
uniform float uPatScale;
uniform vec3 uPatTint;
uniform float uBump;
uniform float uMode;
uniform vec3 uRim;
uniform float uRimStrength;
uniform vec3 uGlow;
uniform float uFlash;
varying vec3 vObjPos;
varying vec3 vObjN;
varying float vMask;
varying float vGlow;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec3 tw = pow(abs(normalize(vObjN)), vec3(4.0));
tw /= (tw.x + tw.y + tw.z);
vec3 tp = vObjPos * uPatScale;
float pat = uMode > 0.5
  ? texture2D(uPattern, vec2(tp.z, tp.y * 0.35 + abs(tp.x) * 0.2)).r
  : texture2D(uPattern, tp.zy).r * tw.x + texture2D(uPattern, tp.xz).r * tw.y + texture2D(uPattern, tp.xy).r * tw.z;
float patM = pat * max(vMask, 0.0);
diffuseColor.rgb *= mix(vec3(1.0), uPatTint, patM);
// Belly plates: soft grooves across the belly, following the body from chest to tail.
float plate = smoothstep(0.8, 0.97, fract((vObjPos.y - vObjPos.z) * 9.0));
diffuseColor.rgb *= 1.0 - plate * max(-vMask, 0.0) * 0.22;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  // Bump from the pattern (screen-space derivatives, no UVs needed).
  float hgt = patM * uBump;
  vec3 sx = dFdx(-vViewPosition);
  vec3 sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal);
  vec3 r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2);
  normal = normalize(abs(det) * normal - grad);
}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `float rimF = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0);
outgoingLight += uRim * smoothstep(0.55, 0.95, rimF) * uRimStrength;
outgoingLight += uGlow * vGlow * 1.6;
outgoingLight = mix(outgoingLight, vec3(1.0, 0.35, 0.3), uFlash * 0.6);
#include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => 'sculpt-skin-v3';
  return mat;
}

/** Inverted hull that follows the skin (pushed along the normal before skinning). */
export function outlineMaterial(width = 0.014): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: 0x14111c, side: THREE.BackSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uOutline = { value: width };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uOutline;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normal * uOutline;');
  };
  m.customProgramCacheKey = () => `sculpt-outline-${width}`;
  return m;
}

// ---------- mesh cache (the mesher is the slow part) ----------

const CACHE = new Map<string, { data: MeshData; spec: SculptSpec; ms: number }>();
const CACHE_MAX = 24;

/** Meshes a genome (cached by genome + detail). */
export function sculptGenome(g: Genome, detail: SculptDetail): { data: MeshData; spec: SculptSpec; ms: number } {
  const key = `${detail}|${JSON.stringify(g)}`;
  const hit = CACHE.get(key);
  if (hit) {
    CACHE.delete(key);
    CACHE.set(key, hit);
    return hit;
  }
  const t0 = performance.now();
  const spec = recipe(g);
  const data = sculpt(spec.prims, { res: SCULPT_RES[detail], colors: spec.colors });
  const tubes = emptyMesh();
  for (const t of spec.tubes) tube({ ...t, sides: detail === 'longe' ? 4 : detail === 'baixo' ? 5 : t.sides }, tubes);
  appendMesh(data, tubes);
  const out = { data, spec, ms: performance.now() - t0 };
  CACHE.set(key, out);
  if (CACHE.size > CACHE_MAX) CACHE.delete(CACHE.keys().next().value!);
  return out;
}

export function toGeometry(m: MeshData): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(m.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(m.nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(m.col, 3));
  g.setAttribute('aMask', new THREE.Float32BufferAttribute(m.mask, 1));
  g.setAttribute('aGlow', new THREE.Float32BufferAttribute(m.glow, 1));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(m.skinI, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(m.skinW, 4));
  g.setIndex(m.idx);
  g.computeBoundingSphere();
  return g;
}

const v3 = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]);

/** A built monster: skinned body, bones by role, eyes, triangle count. */
export class SculptedMonster {
  readonly root = new THREE.Group();
  readonly mesh: THREE.SkinnedMesh;
  readonly bones: THREE.Bone[];
  readonly specBones: BoneSpec[];
  readonly eyes: THREE.Mesh[] = [];
  readonly tris: number;
  readonly ms: number;
  readonly hover: number;
  private readonly rest: THREE.Quaternion[];
  private time = Math.random() * 10;
  private readonly mat: THREE.MeshToonMaterial;

  constructor(
    readonly genome: Genome,
    detail: SculptDetail = 'alto',
    opts: { outline?: boolean } = {},
  ) {
    const { data, spec, ms } = sculptGenome(genome, detail);
    this.ms = ms;
    this.hover = spec.hover;
    const pal = genome.palette;
    const body = new THREE.Color(pal.body);
    const accent = new THREE.Color(pal.accent);
    const tint = new THREE.Color(
      Math.min(1.2, Math.max(0.3, accent.r / Math.max(0.05, body.r))),
      Math.min(1.2, Math.max(0.3, accent.g / Math.max(0.05, body.g))),
      Math.min(1.2, Math.max(0.3, accent.b / Math.max(0.05, body.b))),
    )
      .lerp(new THREE.Color(1, 1, 1), 0.35)
      .multiplyScalar(0.8);
    this.mat = skinMaterial({
      pattern: patternTexture(spec.pattern),
      patternScale: spec.pattern === 'escamas' ? 1.0 : spec.pattern === 'pintas' ? 1.1 : 1.3,
      patternTint: spec.pattern === 'nenhum' ? new THREE.Color(0.94, 0.94, 0.99) : tint,
      bump: spec.pattern === 'escamas' ? 0.22 : 0,
      mode: spec.pattern === 'listras' ? 1 : 0,
      rim: new THREE.Color(pal.core).lerp(new THREE.Color(0xffffff), 0.55),
      rimStrength: 0.28,
      glow: new THREE.Color(pal.core),
    });
    const geo = toGeometry(data);
    this.tris = triCount(data);
    this.mesh = new THREE.SkinnedMesh(geo, this.mat);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    // Skeleton: bind pose has no rotations, so local offsets are position deltas.
    this.specBones = spec.bones;
    this.bones = spec.bones.map(() => new THREE.Bone());
    spec.bones.forEach((b, i) => {
      const parent = b.parent >= 0 ? spec.bones[b.parent].pos : ([0, 0, 0] as V3);
      this.bones[i].position.set(b.pos[0] - parent[0], b.pos[1] - parent[1], b.pos[2] - parent[2]);
      if (b.parent >= 0) this.bones[b.parent].add(this.bones[i]);
    });
    this.mesh.add(this.bones[0]);
    this.root.add(this.mesh);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(this.bones));
    this.rest = this.bones.map((b) => b.quaternion.clone());
    if (opts.outline) {
      const o = new THREE.SkinnedMesh(geo, outlineMaterial());
      o.frustumCulled = false;
      o.bind(this.mesh.skeleton, this.mesh.bindMatrix);
      this.root.add(o);
    }
    // Eyes: textured spheres parented to the head bone.
    const eyeMat = new THREE.MeshToonMaterial({
      map: eyeTexture(new THREE.Color(pal.core).lerp(new THREE.Color(pal.accent), 0.3).getHex()),
      gradientMap: sculptRamp(),
    });
    const seg = detail === 'longe' ? 8 : detail === 'baixo' ? 12 : 20;
    for (const e of spec.eyes) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(e.r, seg, Math.round(seg * 0.7)), eyeMat);
      const bonePos = spec.bones[e.bone].pos;
      m.position.copy(v3(e.pos)).sub(v3(bonePos));
      m.rotation.y = e.side * 0.1; // a touch outwards, like real eyes
      this.bones[e.bone].add(m);
      this.eyes.push(m);
    }
    this.root.position.y = this.hover;
  }

  /** Idle used by the gallery: breathing, head look-around, tail and ear sway, blink. */
  idle(dt: number): void {
    this.time += dt;
    const t = this.time;
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    this.specBones.forEach((b, i) => {
      const bone = this.bones[i];
      bone.quaternion.copy(this.rest[i]);
      let x = 0;
      let y = 0;
      let z = 0;
      switch (b.role) {
        case 'chest':
          x = Math.sin(t * 1.6) * 0.03;
          break;
        case 'head':
          y = Math.sin(t * 0.45) * 0.35 * Math.max(0, Math.sin(t * 0.21 + 1));
          x = Math.sin(t * 0.9) * 0.05;
          break;
        case 'tail':
          y = Math.sin(t * 1.8 - (b.chain ?? 0) * 0.6) * 0.16;
          break;
        case 'ear':
          z = Math.sin(t * 2.2 + b.side) * 0.08 * b.side;
          break;
        case 'armU':
          z = -b.side * (0.08 + Math.sin(t * 1.6) * 0.03);
          break;
        case 'armL':
          x = -0.25 + Math.sin(t * 1.6 + 0.5) * 0.04;
          break;
        case 'wing':
          z = Math.sin(t * 1.2) * 0.12 * b.side;
          break;
        case 'jaw':
          x = Math.max(0, Math.sin(t * 0.7)) * 0.05;
          break;
        default:
          break;
      }
      if (x || y || z) bone.quaternion.multiply(q.setFromEuler(e.set(x, y, z)));
    });
    // Blink: squash the eyes vertically for a moment every few seconds.
    const blink = t % 3.7 < 0.12 ? 0.1 : 1;
    for (const eye of this.eyes) eye.scale.y = blink;
    this.root.position.y = this.hover + (this.hover ? Math.sin(t * 1.3) * 0.05 : 0);
  }

  set wireframe(on: boolean) {
    this.mat.wireframe = on;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mat.dispose();
    for (const e of this.eyes) e.geometry.dispose();
  }
}
