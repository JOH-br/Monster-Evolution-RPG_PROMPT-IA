import * as THREE from 'three';
import type { QualityPreset } from '../core/quality';
import { BIOMES, BIOME_IDS, type BiomeWeights } from '../world/biomes';

const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SKY_FRAGMENT = /* glsl */ `
uniform vec3 topColor;
uniform vec3 horizonColor;
varying vec3 vDir;
void main() {
  float h = vDir.y;
  vec3 c = h > 0.0 ? mix(horizonColor, topColor, pow(min(h * 1.4, 1.0), 0.7)) : horizonColor;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

/** Owns the WebGL renderer, scene, camera, lights, sky and fog. */
export class GameRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly sun: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;
  private readonly fog: THREE.Fog;
  private readonly sky: THREE.Mesh;
  private readonly skyUniforms: { topColor: { value: THREE.Color }; horizonColor: { value: THREE.Color } };
  private preset: QualityPreset;
  private readonly tmpTop = new THREE.Color();
  /** Day/night and weather (phase 11). */
  private look = { tint: new THREE.Color(1, 1, 1), sunDir: new THREE.Vector3(30, 55, 18).normalize(), fog: 1 };
  private readonly baseFog = { near: 0, far: 0 };
  private readonly tmpHorizon = new THREE.Color();
  private readonly biomeColors = BIOME_IDS.map((id) => ({
    top: new THREE.Color(BIOMES[id].skyTop),
    horizon: new THREE.Color(BIOMES[id].skyHorizon),
  }));

  constructor(canvas: HTMLCanvasElement, preset: QualityPreset) {
    this.preset = preset;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: preset.antialias, powerPreference: 'high-performance' });
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, preset.viewDistance + 40);

    this.hemi = new THREE.HemisphereLight(0xdfefff, 0x5b4a36, 1.6);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.04;
    const sc = this.sun.shadow.camera;
    sc.left = -38;
    sc.right = 38;
    sc.top = 38;
    sc.bottom = -38;
    sc.near = 1;
    sc.far = 160;
    this.scene.add(this.sun, this.sun.target);

    this.fog = new THREE.Fog(0xbfe3f2, preset.viewDistance * 0.35, preset.viewDistance);
    this.scene.fog = this.fog;

    this.skyUniforms = { topColor: { value: new THREE.Color(0x3f86d6) }, horizonColor: { value: new THREE.Color(0xbfe3f2) } };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), skyMat);
    this.sky.renderOrder = -1;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);

    this.applyQuality(preset);
  }

  applyQuality(preset: QualityPreset): void {
    const shadowsChanged = preset.shadows !== this.renderer.shadowMap.enabled;
    this.preset = preset;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap));
    this.renderer.shadowMap.enabled = preset.shadows;
    this.sun.castShadow = preset.shadows;
    if (this.sun.shadow.mapSize.x !== preset.shadowMapSize) {
      this.sun.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.fog.near = preset.viewDistance * 0.35;
    this.fog.far = preset.viewDistance;
    this.baseFog.near = this.fog.near;
    this.baseFog.far = this.fog.far;
    this.camera.far = preset.viewDistance + 40;
    this.sky.scale.setScalar(preset.viewDistance + 20);
    this.camera.updateProjectionMatrix();
    if (shadowsChanged) {
      // Materials compile shadow code only when shadows are on: force a recompile.
      this.scene.traverse((obj) => {
        const mat = (obj as THREE.Mesh).material;
        if (!mat) return;
        for (const m of Array.isArray(mat) ? mat : [mat]) m.needsUpdate = true;
      });
    }
    this.resize();
  }

  get shadowsEnabled(): boolean {
    return this.preset.shadows;
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  /** Blends sky and fog towards the biome the player stands in. */
  setAtmosphere(weights: BiomeWeights, dtBlend: number): void {
    this.tmpTop.setRGB(0, 0, 0);
    this.tmpHorizon.setRGB(0, 0, 0);
    BIOME_IDS.forEach((id, i) => {
      const w = weights[id];
      if (w <= 0) return;
      const c = this.biomeColors[i];
      this.tmpTop.r += c.top.r * w;
      this.tmpTop.g += c.top.g * w;
      this.tmpTop.b += c.top.b * w;
      this.tmpHorizon.r += c.horizon.r * w;
      this.tmpHorizon.g += c.horizon.g * w;
      this.tmpHorizon.b += c.horizon.b * w;
    });
    this.tmpTop.multiply(this.look.tint);
    this.tmpHorizon.multiply(this.look.tint);
    this.skyUniforms.topColor.value.lerp(this.tmpTop, dtBlend);
    this.skyUniforms.horizonColor.value.lerp(this.tmpHorizon, dtBlend);
    this.fog.color.copy(this.skyUniforms.horizonColor.value);
  }

  /** Sun or moon, light levels, sky tint and fog distance for the time of day and the weather. */
  setSky(look: { sunDir: [number, number, number]; sunIntensity: number; sunColor: number; hemiIntensity: number; tint: [number, number, number]; fog: number }, blend = 1): void {
    this.look.tint.lerp(new THREE.Color(look.tint[0], look.tint[1], look.tint[2]), blend);
    this.look.sunDir.set(look.sunDir[0], look.sunDir[1], look.sunDir[2]);
    this.look.fog += (look.fog - this.look.fog) * blend;
    this.sun.intensity += (look.sunIntensity - this.sun.intensity) * blend;
    this.sun.color.lerp(new THREE.Color(look.sunColor), blend);
    this.hemi.intensity += (look.hemiIntensity - this.hemi.intensity) * blend;
    this.fog.near = this.baseFog.near * this.look.fog;
    this.fog.far = Math.max(40, this.baseFog.far * this.look.fog);
  }

  /** Keeps the sun (and its shadow box) centred on the player. */
  followFocus(x: number, y: number, z: number): void {
    const d = this.look.sunDir;
    this.sun.position.set(x + d.x * 64, y + d.y * 64, z + d.z * 64);
    this.sun.target.position.set(x, y, z);
    this.sky.position.copy(this.camera.position);
  }

  render(): void {
    this.sky.position.copy(this.camera.position);
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Split screen (phase 13): one render per player into its rectangle (CSS pixels, origin top-left).
   * Each camera gets the aspect of its own rectangle.
   */
  renderViews(views: ReadonlyArray<{ camera: THREE.PerspectiveCamera; rect: { x: number; y: number; w: number; h: number } }>): void {
    const H = window.innerHeight;
    this.renderer.setScissorTest(true);
    for (const v of views) {
      const y = H - v.rect.y - v.rect.h;
      this.renderer.setViewport(v.rect.x, y, v.rect.w, v.rect.h);
      this.renderer.setScissor(v.rect.x, y, v.rect.w, v.rect.h);
      const aspect = v.rect.w / Math.max(1, v.rect.h);
      if (Math.abs(v.camera.aspect - aspect) > 1e-4) {
        v.camera.aspect = aspect;
        v.camera.updateProjectionMatrix();
      }
      this.sky.position.copy(v.camera.position);
      this.renderer.render(this.scene, v.camera);
    }
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, window.innerWidth, H);
  }

  /** A camera for another player, matching the main one. */
  makeCamera(): THREE.PerspectiveCamera {
    return new THREE.PerspectiveCamera(this.camera.fov, 1, this.camera.near, this.camera.far);
  }
}
