/**
 * Sculpted skin pieces (phase 16): toon ramp, the skin material (pattern, bump,
 * rim light, glow, hit flash), the skinned outline and MeshData → BufferGeometry.
 * The monster itself is SculptCreature; geometry comes from sculptService.
 */
import * as THREE from 'three';
import type { MeshData } from './field';
import { SCULPT_RES, type SculptDetail } from './sculptService';
export { SCULPT_RES, type SculptDetail };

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
// Altura do padrão em 16 bits (R alto, G baixo); B é o relevo iluminado de cima (0,5 = plano).
float patH(vec2 uv) { vec4 c = texture2D(uPattern, uv); return c.r * (65280.0 / 65535.0) + c.g * (255.0 / 65535.0); }
float patR(vec2 uv) { return texture2D(uPattern, uv).b - 128.0 / 255.0; }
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
  ? patH(vec2(tp.z, tp.y * 0.35 + abs(tp.x) * 0.2))
  : patH(tp.zy) * tw.x + patH(tp.xz) * tw.y + patH(tp.xy) * tw.z;
float patM = pat * max(vMask, 0.0);
diffuseColor.rgb *= mix(vec3(1.0), uPatTint, patM);
// Relevo pintado (liso, sem derivada na tela): só as escamas têm B fora de 0,5.
float rel = uMode > 0.5 ? 0.0 : (patR(tp.zy) * tw.x + patR(tp.xz) * tw.y + patR(tp.xy) * tw.z);
diffuseColor.rgb *= 1.0 + rel * 1.8 * max(vMask, 0.0);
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
  mat.customProgramCacheKey = () => 'sculpt-skin-v4';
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
