import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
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

/**
 * Ondas de calor (fase 28, só no preset Alta): desloca a imagem com ruído dentro de até 4 círculos na tela,
 * mais forte acima da fonte (o ar quente sobe). Só roda quando há fonte viva.
 */
const CALOR = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    fontes: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
    n: { value: 0 },
    tempo: { value: 0 },
    aspecto: { value: 1 },
  },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
uniform vec4 fontes[4];
uniform int n;
uniform float tempo;
uniform float aspecto;
varying vec2 vUv;
void main() {
  vec2 off = vec2(0.0);
  for (int i = 0; i < 4; i++) {
    if (i >= n) break;
    vec4 f = fontes[i];
    vec2 d = vUv - f.xy;
    d.x *= aspecto;
    float m = smoothstep(1.0, 0.2, length(d) / max(0.001, f.z)) * f.w * smoothstep(-0.35, 0.15, d.y);
    off += vec2(sin(vUv.y * 90.0 + tempo * 9.0 + float(i) * 1.7), cos(vUv.x * 75.0 - tempo * 7.0)) * 0.0045 * m;
  }
  gl_FragColor = texture2D(tDiffuse, vUv + off);
}`,
};

/** Uma fonte de calor no mundo (o motor de efeitos publica a lista). */
export interface FonteCalor {
  x: number;
  y: number;
  z: number;
  raio: number;
  forca: number;
  restante: number;
  total: number;
}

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
  private bloomPass: UnrealBloomPass | null = null;
  /** Ondas de calor (fase 28): passe existe só na Alta; roda só com fonte viva na tela. */
  private calorPass: ShaderPass | null = null;
  private calorAtivo = false;
  private readonly tmpCalor = new THREE.Vector3();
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
    // Saiu da Alta: o passe de calor sai da cadeia; entrou: entra na próxima vez que precisar.
    if (this.composer && !!this.calorPass !== preset.ondasDeCalor) this.montarComposer();
    if (!preset.ondasDeCalor) this.calorAtivo = false;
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
    if (on) this.montarComposer();
    if (this.bloomPass) this.bloomPass.enabled = on;
    this.resize();
  }

  /**
   * Cadeia de pós-processamento: render, bloom (se ligado), calor (só na Alta) e saída. Na Média a cadeia
   * fica igual à da fase 15 (três passes): o calor não entra.
   */
  private montarComposer(): void {
    const querCalor = this.preset.ondasDeCalor;
    if (this.composer && !!this.calorPass === querCalor) return;
    if (this.composer) {
      this.composer.dispose();
      this.calorPass?.material.dispose();
      this.calorPass = null;
    }
    const c = new EffectComposer(this.renderer);
    c.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.85, 0.45, this.bloomThreshold);
    this.bloomPass.enabled = this.bloomOn;
    c.addPass(this.bloomPass);
    if (querCalor) {
      this.calorPass = new ShaderPass(CALOR);
      this.calorPass.enabled = false;
      c.addPass(this.calorPass);
    }
    c.addPass(new OutputPass());
    this.composer = c;
  }

  /** Passes da cadeia de pós-processamento (para o teste de custo do bloom). */
  get passes(): string[] {
    // Nomes fixos (o build minifica os nomes das classes).
    const nome = (p: unknown): string =>
      p === this.bloomPass ? 'bloom' : p === this.calorPass ? 'calor' : p instanceof RenderPass ? 'render' : p instanceof OutputPass ? 'saida' : 'outro';
    return this.composer ? this.composer.passes.map(nome) : [];
  }

  /**
   * Fontes de calor deste quadro (o motor de efeitos publica `motor.calor`). Só faz algo na Alta.
   * Projeta até 4 fontes na tela; sem fonte, o passe nem roda.
   */
  setCalor(fontes: readonly FonteCalor[], tempo: number): void {
    if (!this.preset.ondasDeCalor) {
      this.calorAtivo = false;
      return;
    }
    this.montarComposer();
    const pass = this.calorPass;
    if (!pass) return;
    const u = pass.uniforms as typeof CALOR.uniforms;
    let n = 0;
    const cam = this.camera;
    const meiaAltura = Math.tan(((cam.fov * Math.PI) / 180) * 0.5);
    for (const f of fontes) {
      if (n >= 4) break;
      const v = this.tmpCalor.set(f.x, f.y, f.z);
      const dist = v.distanceTo(cam.position);
      v.project(cam);
      if (v.z > 1 || Math.abs(v.x) > 1.4 || Math.abs(v.y) > 1.4) continue;
      const vida = Math.min(1, f.restante / Math.max(0.001, Math.min(0.5, f.total)));
      u.fontes.value[n].set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, (f.raio / Math.max(0.5, dist * meiaAltura)) * 0.5, f.forca * vida);
      n++;
    }
    u.n.value = n;
    u.tempo.value = tempo;
    u.aspecto.value = cam.aspect;
    this.calorAtivo = n > 0;
    pass.enabled = n > 0;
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
    if ((this.bloomOn || this.calorAtivo) && this.composer) this.composer.render();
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
