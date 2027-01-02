import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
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
  /** Bloom (phase 15): only colours brighter than white glow, i.e. magic boosted above 1. */
  private composer: EffectComposer | null = null;
  private bloomOn = false;
  /** Brightness a colour needs to glow. */
  readonly bloomThreshold = 1.05;
  private readonly tmpTop = new THREE.Color();
  /** Day/night and weather (phase 11). */
  private look = { tint: new THREE.Color(1, 1, 1), sunDir: new THREE.Vector3(30, 55, 18).normalize(), fog: 1 };
  private readonly baseFog = { near: 0, far: 0 };
  private readonly tmpHorizon = new THREE.Color();
  /** Fase 31: névoa e cor do céu da região (pântano, planalto), misturadas suavemente. */
  private interior = false;
  private readonly fundoInterior = new THREE.Color(0x0c0a10);
  private readonly regiao = { nevoa: 0, peso: 0, top: new THREE.Color(), horizon: new THREE.Color(), tmp: new THREE.Color() };
  private readonly biomeColors = BIOME_IDS.map((id) => ({
    top: new THREE.Color(BIOMES[id].skyTop),
    horizon: new THREE.Color(BIOMES[id].skyHorizon),
  }));

  constructor(canvas: HTMLCanvasElement, preset: QualityPreset) {
    this.preset = preset;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: preset.antialias, powerPreference: 'high-performance' });
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Counted per frame (bloom renders in several passes).
    this.renderer.info.autoReset = false;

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

  setBloom(on: boolean): void {
    this.bloomOn = on;
    if (on && !this.composer) {
      const c = new EffectComposer(this.renderer);
      c.addPass(new RenderPass(this.scene, this.camera));
      c.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.85, 0.45, this.bloomThreshold));
      c.addPass(new OutputPass());
      this.composer = c;
    }
    this.resize();
  }

  get bloom(): boolean {
    return this.bloomOn && !!this.composer;
  }

  /** Draw calls and triangles of the last frame (phase 15, for the FPS panel and tests). */
  get stats(): { calls: number; triangles: number } {
    return { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles };
  }

  get shadowsEnabled(): boolean {
    return this.preset.shadows;
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
    }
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
    if (this.regiao.peso > 0) {
      this.tmpTop.lerp(this.regiao.top, this.regiao.peso);
      this.tmpHorizon.lerp(this.regiao.horizon, this.regiao.peso);
    }
    this.tmpTop.multiply(this.look.tint);
    this.tmpHorizon.multiply(this.look.tint);
    this.skyUniforms.topColor.value.lerp(this.tmpTop, dtBlend);
    this.skyUniforms.horizonColor.value.lerp(this.tmpHorizon, dtBlend);
    this.fog.color.copy(this.skyUniforms.horizonColor.value);
  }

  /**
   * Fase 31: atmosfera da região onde a câmera está (`atmosferaEm`). A névoa aproxima a neblina
   * (no pântano, a vista cai para cerca de 45%) e a cor do céu da região entra pelo peso dela.
   * Chamar a cada quadro, depois de `setAtmosphere`, com o mesmo `blend`.
   */
  setRegiao(a: { nevoa: number; ceu: number; horizonte: number; pesoCor: number }, blend = 1): void {
    const r = this.regiao;
    r.nevoa += (a.nevoa - r.nevoa) * blend;
    r.peso += (a.pesoCor - r.peso) * blend;
    r.top.lerp(r.tmp.setHex(a.ceu), r.peso > 0.001 ? blend : 1);
    r.horizon.lerp(r.tmp.setHex(a.horizonte), r.peso > 0.001 ? blend : 1);
    this.applyFog();
  }

  /**
   * Fase 31: dentro de um espaço fechado (masmorra, casa, Toca) não há céu nem neblina; o fundo fica
   * escuro. O mundo em volta é escondido pelo jogo (`jogo/mapa31.ts`).
   */
  setInterior(on: boolean): void {
    this.interior = on;
    this.scene.fog = on ? null : this.fog;
    this.sky.visible = !on;
    this.scene.background = on ? this.fundoInterior : null;
  }

  get emInterior(): boolean {
    return this.interior;
  }

  /** Névoa da região agora (0 a 1) e o alcance da neblina: para os testes. */
  get nevoaAgora(): { nevoa: number; near: number; far: number } {
    return { nevoa: this.regiao.nevoa, near: this.fog.near, far: this.fog.far };
  }

  /** Neblina de agora: a do clima e da hora vezes a névoa da região. */
  private applyFog(): void {
    const n = this.regiao.nevoa;
    this.fog.near = this.baseFog.near * this.look.fog * (1 - n);
    this.fog.far = Math.max(40, this.baseFog.far * this.look.fog * (1 - 0.85 * n));
  }

  /** Sun or moon, light levels, sky tint and fog distance for the time of day and the weather. */
  setSky(look: { sunDir: [number, number, number]; sunIntensity: number; sunColor: number; hemiIntensity: number; tint: [number, number, number]; fog: number }, blend = 1): void {
    this.look.tint.lerp(new THREE.Color(look.tint[0], look.tint[1], look.tint[2]), blend);
    this.look.sunDir.set(look.sunDir[0], look.sunDir[1], look.sunDir[2]);
    this.look.fog += (look.fog - this.look.fog) * blend;
    this.sun.intensity += (look.sunIntensity - this.sun.intensity) * blend;
    this.sun.color.lerp(new THREE.Color(look.sunColor), blend);
    this.hemi.intensity += (look.hemiIntensity - this.hemi.intensity) * blend;
    this.applyFog();
  }

  /** Fase 36 (Poção olho-de-coruja): a luz do céu não fica abaixo deste mínimo neste quadro. O céu volta sozinho depois. */
  clarearNoite(minimo: number): void {
    if (this.hemi.intensity < minimo) this.hemi.intensity = minimo;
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
    this.renderer.info.reset();
    if (this.bloomOn && this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  /**
   * Split screen (phase 13): one render per player into its rectangle (CSS pixels, origin top-left).
   * Each camera gets the aspect of its own rectangle.
   */
  renderViews(views: ReadonlyArray<{ camera: THREE.PerspectiveCamera; rect: { x: number; y: number; w: number; h: number } }>): void {
    const H = window.innerHeight;
    this.renderer.info.reset();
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
