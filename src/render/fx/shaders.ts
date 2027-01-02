/**
 * Shaders das formas de efeito (fase 28). Um shader por primitiva, com vários estilos escolhidos por instância.
 * Tudo procedural: ruído de valor (hash) e fbm no próprio shader, nenhuma textura.
 *
 * Atributos por instância:
 * - aCor   = (r, g, b, opacidade máxima); a cor já vem multiplicada pelo brilho quando é magia;
 * - aFx    = (progresso 0..1, opacidade de entrada/saída, semente, estilo);
 * - aExtra = (modo: 0 deitado/de pé, 1 virado para a câmera; retângulo 0/1; aspecto; aditivo 0/1).
 * Mistura: fator (1, 1 − alfa). Com aditivo = 1 o alfa de saída é 0 e a cor soma (magia);
 * com aditivo = 0 é a mistura normal pré-multiplicada (não passa de 1, então não acende o bloom).
 */

export const COMUM = /* glsl */ `
uniform float uTempo;
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ruido(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) { return ruido(p) * 0.55 + ruido(p * 2.03 + 1.7) * 0.3 + ruido(p * 4.01 + 3.1) * 0.15; }
float faixa(float x, float a, float b, float s) { return smoothstep(a - s, a, x) * (1.0 - smoothstep(b, b + s, x)); }
`;

export const VERTEX = /* glsl */ `
attribute vec4 aCor;
attribute vec4 aFx;
attribute vec4 aExtra;
varying vec2 vUv;
varying vec4 vCor;
varying vec4 vFx;
varying vec4 vExtra;
varying vec3 vN;
varying vec3 vV;
varying vec3 vPos;
void main() {
  vUv = uv;
  vCor = aCor;
  vFx = aFx;
  vExtra = aExtra;
  vPos = position;
  vec4 mv;
  if (aExtra.x > 0.5) {
    // Virado para a câmera: o centro vem da instância, o tamanho da escala x dela.
    vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float sx = length(instanceMatrix[0].xyz);
    float sy = length(instanceMatrix[1].xyz);
    mv = c + vec4(position.x * sx, position.y * sy, 0.0, 0.0);
    vN = vec3(0.0, 0.0, 1.0);
  } else {
    mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
  }
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

/** Saída comum: cor e alfa, no modo aditivo ou normal. */
const SAIDA = /* glsl */ `
  a *= vCor.a * vFx.y;
  if (a <= 0.003) discard;
  gl_FragColor = vec4(col * a, a * (1.0 - vExtra.w));
  #include <colorspace_fragment>
`;

const CABECALHO = /* glsl */ `
varying vec2 vUv;
varying vec4 vCor;
varying vec4 vFx;
varying vec4 vExtra;
varying vec3 vN;
varying vec3 vV;
varying vec3 vPos;
`;

/** Anel: onda, fino, ruído (dissolve), fechando (aviso de aparar), runas. */
export const ANEL = /* glsl */ `
${CABECALHO}
${COMUM}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float ang = atan(p.y, p.x);
  float t = vFx.x;
  float e = floor(vFx.w + 0.5);
  float sd = vFx.z * 17.0;
  vec3 col = vCor.rgb;
  float a = 0.0;
  if (e < 0.5) {
    // onda: faixa que afina enquanto abre, com um véu por dentro
    float w = mix(0.22, 0.05, t);
    a = faixa(r, 0.96 - w, 0.96, 0.03) + smoothstep(0.96, 0.2, r) * 0.18 * (1.0 - t);
    a *= pow(1.0 - t, 1.3);
    col = mix(col, vec3(1.0), faixa(r, 0.93, 0.96, 0.02) * 0.5);
  } else if (e < 1.5) {
    // fino: traço nítido
    a = faixa(r, 0.9, 0.98, 0.02) * (1.0 - t * t);
  } else if (e < 2.5) {
    // ruído: anel grosso que se desfaz por ruído (dissolve) com borda clara no limiar
    float n = fbm(vec2(ang * 3.0 + sd, r * 4.0 - t * 2.0));
    float corte = t * 1.1;
    float m = faixa(r, 0.62, 0.98, 0.05);
    a = m * smoothstep(corte, corte + 0.08, n);
    col = mix(col, vec3(1.0), smoothstep(corte + 0.12, corte, n) * m * 0.7);
  } else if (e < 3.5) {
    // fechando: anel grosso, serrilhado girando; acende mais perto do fim
    float dente = step(0.5, fract(ang * 3.8197 + uTempo * 0.6));
    a = faixa(r, 0.84, 0.98, 0.02) * (0.6 + 0.4 * dente);
    a += smoothstep(0.98, 0.6, r) * 0.08;
    a *= 0.45 + 0.55 * t + 0.25 * sin(uTempo * (8.0 + t * 20.0)) * t;
    col = mix(col, vec3(1.0), t * t * 0.6);
  } else {
    // runas: traços curtos que giram, com um aro fino por dentro
    float seg = fract(ang * 1.9099 * 2.0 + uTempo * 0.25 + sd);
    float traco = step(0.2, seg) * step(seg, 0.75) * (0.7 + 0.3 * step(0.45, fract(seg * 3.0)));
    a = faixa(r, 0.82, 0.95, 0.02) * traco + faixa(r, 0.7, 0.73, 0.02) * 0.7;
    float fade = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.85, 1.0, t));
    a *= fade;
  }
${SAIDA}
}`;

/** Disco: brilho, redemoinho, rachado, poça, aviso, listras, setas, névoa, prisma. */
export const DISCO = /* glsl */ `
${CABECALHO}
${COMUM}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float ret = vExtra.y;
  float r = ret > 0.5 ? max(abs(p.x), abs(p.y)) : length(p);
  float ang = atan(p.y, p.x);
  float t = vFx.x;
  float e = floor(vFx.w + 0.5);
  float sd = vFx.z * 31.0;
  vec3 col = vCor.rgb;
  float a = 0.0;
  float entra = smoothstep(0.0, 0.08, t);
  float sai = 1.0 - smoothstep(0.8, 1.0, t);
  if (e < 0.5) {
    // brilho radial (clarão, carga, lampejo)
    a = exp(-r * r * 4.5) * (1.0 - smoothstep(0.85, 1.0, r)) * pow(1.0 - t, 1.6);
    col = mix(col, vec3(1.0), exp(-r * r * 18.0) * 0.6);
  } else if (e < 1.5) {
    // redemoinho: braços em espiral que giram para dentro
    float s = sin(ang * 3.0 + r * 9.0 - uTempo * 5.0 + sd);
    float n = fbm(p * 3.0 + uTempo * 0.3);
    a = (0.35 + 0.65 * smoothstep(-0.2, 0.8, s + (n - 0.5))) * smoothstep(1.0, 0.75, r) * entra * sai;
    col *= mix(0.45, 1.25, smoothstep(0.1, 0.9, r) * (0.5 + 0.5 * s));
  } else if (e < 2.5) {
    // rachado: chão escuro com rachaduras em brasa que tremem
    vec2 q = p * 3.2 + sd;
    float n1 = abs(fbm(q) - 0.5);
    float n2 = abs(fbm(q * 1.9 + 7.0) - 0.5);
    float racha = smoothstep(0.06, 0.0, min(n1, n2 * 1.2));
    float pisca = 0.75 + 0.25 * sin(uTempo * 7.0 + fbm(q * 0.7) * 12.0);
    float borda = smoothstep(1.0, 0.6, r + (fbm(p * 2.0 + sd) - 0.5) * 0.35);
    a = borda * (0.55 + racha * 0.45) * entra * sai;
    col = mix(col * 0.22, col * 1.15 + vec3(0.2, 0.1, 0.0), racha * pisca);
  } else if (e < 3.5) {
    // poça: borda irregular, ondinhas e um reflexo
    float bord = r + (fbm(p * 2.2 + sd) - 0.5) * 0.4;
    float m = smoothstep(0.95, 0.8, bord);
    float onda = 0.5 + 0.5 * sin(r * 22.0 - uTempo * 4.0);
    float reflexo = smoothstep(0.35, 0.0, length(p - vec2(-0.3, 0.3))) * 0.35;
    a = m * (0.75 + onda * 0.15) * entra * sai;
    col = col * (0.85 + onda * 0.2) + reflexo;
  } else if (e < 4.5) {
    // aviso genérico: enche do centro
    a = (faixa(r, 0.9, 0.99, 0.02) + step(r, t) * 0.35) * entra;
  } else if (e < 5.5) {
    // listras (área): borda firme, listras diagonais andando e o enchimento crescendo
    float list = step(0.5, fract((p.x + p.y) * 3.0 - uTempo * 0.8));
    float fill = smoothstep(t + 0.02, t - 0.02, ret > 0.5 ? (p.y * 0.5 + 0.5) : r);
    a = faixa(r, 0.92, 0.99, 0.02) + list * 0.22 * smoothstep(1.0, 0.9, r) + fill * 0.35 * smoothstep(1.0, 0.95, r);
    a *= entra;
    col = mix(col, vec3(1.0), smoothstep(0.85, 1.0, t) * 0.5 * (0.5 + 0.5 * sin(uTempo * 30.0)));
  } else if (e < 6.5) {
    // setas (esquivável): borda + divisas apontando para fora, correndo para fora
    float x = ret > 0.5 ? p.y : r;
    float lado = ret > 0.5 ? abs(p.x) : abs(fract(ang * 1.2732) - 0.5) * 1.6;
    float seta = step(0.5, fract(x * 3.0 - lado * 0.9 - uTempo * 1.6));
    float fill = smoothstep(t + 0.02, t - 0.02, ret > 0.5 ? (p.y * 0.5 + 0.5) : r);
    a = faixa(r, 0.92, 0.99, 0.02) + seta * 0.28 * smoothstep(1.0, 0.9, r) + fill * 0.3 * smoothstep(1.0, 0.95, r);
    a *= entra;
    col = mix(col, vec3(1.0), smoothstep(0.85, 1.0, t) * 0.5 * (0.5 + 0.5 * sin(uTempo * 30.0)));
  } else if (e < 7.5) {
    // névoa: manchas de fbm rolando devagar, bordas macias
    vec2 q = p * 2.2 + vec2(uTempo * 0.05, -uTempo * 0.03) + sd;
    float n = fbm(q) * 0.7 + fbm(q * 2.3 - uTempo * 0.04) * 0.3;
    a = smoothstep(0.32, 0.8, n) * smoothstep(1.0, 0.55, r);
    col = col * (0.9 + n * 0.2);
  } else {
    // prisma: arco de espectro na metade de cima
    float h = (r - 0.55) / 0.4;
    vec3 arco = clamp(abs(fract(h + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
    a = faixa(r, 0.55, 0.95, 0.05) * smoothstep(-0.1, 0.15, p.y) * (1.0 - t) * smoothstep(0.0, 0.1, t);
    col = mix(arco, vec3(1.0), 0.15) * length(vCor.rgb) * 0.6;
  }
${SAIDA}
}`;

/** Esfera: fresnel, sólido, eclipse, hexágonos (escudo), dissolve. */
export const ESFERA = /* glsl */ `
${CABECALHO}
${COMUM}
void main() {
  float t = vFx.x;
  float e = floor(vFx.w + 0.5);
  float fr = 1.0 - abs(dot(normalize(vN), vV));
  vec3 col = vCor.rgb;
  float a = 0.0;
  if (e < 0.5) {
    a = (pow(fr, 2.2) + 0.08) * pow(1.0 - t, 1.4);
  } else if (e < 1.5) {
    float miolo = 1.0 - fr;
    a = (0.55 + 0.45 * miolo) * pow(1.0 - t, 2.0);
    col = mix(col, vec3(1.0), miolo * miolo * 0.7);
  } else if (e < 2.5) {
    // eclipse: miolo escuro que tapa (alfa) e coroa clara que soma
    float coroa = pow(fr, 3.0) * 1.6;
    float miolo = smoothstep(0.55, 0.2, fr);
    float ent = smoothstep(0.0, 0.1, t) * (1.0 - smoothstep(0.75, 1.0, t));
    vec3 c = col * coroa;
    float ac = miolo * 0.92 * ent;
    c *= ent;
    c *= vCor.a * vFx.y;
    ac *= vCor.a * vFx.y;
    if (ac + length(c) < 0.004) discard;
    gl_FragColor = vec4(c * (1.0 - ac) + vec3(0.02, 0.0, 0.05) * ac, ac);
    #include <colorspace_fragment>
    return;
  } else if (e < 3.5) {
    // escudo: grade de hexágonos na casca, fresnel e uma onda que desce
    vec2 q = vec2(vUv.x * 18.0, vUv.y * 9.0);
    q.x += mod(floor(q.y), 2.0) * 0.5;
    vec2 f = fract(q) - 0.5;
    float hexa = max(abs(f.x) * 1.1547 + abs(f.y) * 0.5, abs(f.y));
    float linha = smoothstep(0.42, 0.48, hexa);
    float onda = smoothstep(0.08, 0.0, abs(fract(vUv.y - uTempo * 0.35) - 0.5) - 0.38);
    a = (pow(fr, 2.0) * 0.8 + linha * (0.25 + onda * 0.5) + 0.04);
    a *= smoothstep(0.0, 0.15, t) * (1.0 - smoothstep(0.92, 1.0, t) * 0.0);
  } else {
    // dissolve: casca que some por ruído com a borda acesa
    float n = fbm(vUv * vec2(8.0, 4.0) + vFx.z * 9.0);
    float limiar = t;
    a = smoothstep(limiar, limiar + 0.06, n) * (0.35 + pow(fr, 1.5) * 0.65);
    col = mix(col, vec3(1.0), smoothstep(limiar + 0.1, limiar, n) * 0.8);
  }
${SAIDA}
}`;

/** Pilar (cilindro aberto, base em 0, topo em 1): luz e vento em espiral. */
export const PILAR = /* glsl */ `
${CABECALHO}
${COMUM}
void main() {
  float t = vFx.x;
  float e = floor(vFx.w + 0.5);
  float h = vUv.y;
  float lado = 1.0 - abs(dot(normalize(vN), vV));
  vec3 col = vCor.rgb;
  float a = 0.0;
  float ent = smoothstep(0.0, 0.1, t) * (1.0 - smoothstep(0.6, 1.0, t));
  if (e < 0.5) {
    float riscos = fbm(vec2(vUv.x * 10.0, h * 2.0 - uTempo * 2.5));
    a = (0.35 + riscos * 0.65) * (1.0 - h) * smoothstep(0.0, 0.08, h) * (0.4 + (1.0 - lado) * 0.6);
    col = mix(col, vec3(1.0), (1.0 - h) * 0.35);
  } else if (e < 1.5) {
    float s = fract(vUv.x * 3.0 + h * 1.6 - uTempo * 1.4);
    a = smoothstep(0.0, 0.1, s) * smoothstep(0.35, 0.1, s) * sin(h * 3.1416) * 0.9;
  } else {
    float s = 0.5 + 0.5 * sin(vUv.x * 18.0 + h * 6.0 - uTempo * 5.0);
    a = s * sin(h * 3.1416) * 0.6;
  }
  a *= ent;
${SAIDA}
}`;

/** Corte: arco que varre (uv.x ao longo do arco), ponta clara e cauda que se desfaz. */
export const CORTE = /* glsl */ `
${CABECALHO}
${COMUM}
void main() {
  float t = vFx.x;
  float cab = t * 1.7;
  float x = vUv.x;
  float dentro = smoothstep(cab - 0.85, cab - 0.1, x) * (1.0 - smoothstep(cab, cab + 0.03, x));
  float grossura = mix(0.15, 1.0, smoothstep(cab - 0.9, cab, x));
  float y = abs(vUv.y - 0.5) * 2.0;
  float miolo = smoothstep(grossura, grossura * 0.2, y);
  float n = fbm(vec2(x * 6.0 - t * 3.0, vUv.y * 3.0) + vFx.z * 5.0);
  float a = dentro * miolo * smoothstep(t * 0.8, t * 0.8 + 0.15, n + 0.25);
  vec3 col = mix(vCor.rgb, vec3(1.0), smoothstep(cab - 0.25, cab, x) * 0.8);
${SAIDA}
}`;

/** Lascas: facetas com luz fixa e borda de fresnel (cristal claro, pedra fosca, vidro com brilho). */
export const LASCA = /* glsl */ `
${CABECALHO}
${COMUM}
void main() {
  float t = vFx.x;
  float e = floor(vFx.w + 0.5);
  vec3 n = normalize(vN);
  float luz = clamp(dot(n, normalize(vec3(0.35, 0.85, 0.4))), 0.0, 1.0);
  float fr = 1.0 - abs(dot(n, vV));
  vec3 col;
  float a;
  if (e < 0.5) {
    col = vCor.rgb * (0.55 + luz * 0.6) + pow(fr, 2.0) * 0.6;
    a = 0.7 + fr * 0.3;
  } else if (e < 1.5) {
    col = vCor.rgb * (0.35 + luz * 0.75);
    a = 1.0;
  } else {
    col = mix(vCor.rgb, vec3(1.0), pow(fr, 1.5)) * (0.6 + luz * 0.5);
    a = 0.55 + fr * 0.45;
  }
  float n2 = hash21(floor(vPos.xz * 6.0 + vFx.z * 13.0));
  a *= smoothstep(1.0, 0.75, t + n2 * 0.08);
${SAIDA}
}`;

/** Fitas (trilhas e raios): viradas para a câmera no vértice. */
export const FITA_VERTEX = /* glsl */ `
attribute float aLado;
attribute vec3 aDir;
attribute vec4 aCor;
attribute vec2 aInfo;
varying vec4 vCor;
varying vec2 vInfo;
varying float vLado;
void main() {
  vCor = aCor;
  vInfo = aInfo;
  vLado = aLado;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec3 d = (modelViewMatrix * vec4(aDir, 0.0)).xyz;
  vec3 lado = cross(normalize(d + vec3(1e-5)), normalize(-mv.xyz));
  float l = length(lado);
  lado = l > 1e-4 ? lado / l : vec3(1.0, 0.0, 0.0);
  mv.xyz += lado * aLado * aInfo.x;
  gl_Position = projectionMatrix * mv;
}`;

export const FITA_FRAGMENT = /* glsl */ `
varying vec4 vCor;
varying vec2 vInfo;
varying float vLado;
void main() {
  float y = abs(vLado);
  float a = smoothstep(1.0, 0.25, y) * vCor.a;
  if (a <= 0.003) discard;
  vec3 col = mix(vCor.rgb, vec3(1.0), smoothstep(0.45, 0.0, y) * 0.55);
  gl_FragColor = vec4(col * a, a * (1.0 - vInfo.y));
  #include <colorspace_fragment>
}`;

/** Fantasma da esquiva perfeita: casca de fresnel sobre a malha do monstro (com skinning do three). */
export const FANTASMA_VERTEX = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
varying vec3 vN;
varying vec3 vV;
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  vN = normalize(transformedNormal);
  vV = normalize(-mvPosition.xyz);
}`;

export const FANTASMA_FRAGMENT = /* glsl */ `
uniform vec3 uCor;
uniform float uAlfa;
varying vec3 vN;
varying vec3 vV;
void main() {
  float fr = 1.0 - abs(dot(normalize(vN), vV));
  float a = (0.12 + pow(fr, 2.0) * 0.88) * uAlfa;
  if (a <= 0.003) discard;
  gl_FragColor = vec4(uCor * a, a * 0.35);
  #include <colorspace_fragment>
}`;
