/**
 * Prévia dos rostos dos chefes novos (fase 32), fora do jogo: abre com o servidor de desenvolvimento do Vite em
 * /tools/smokes/chefes.html. Cada chefe aparece numa cabeça lisa da cor da pele, com o rosto de render/chefesNovos.
 * O smoke tools/smokes/smoke32.py lê os pixels de cada quarto da tela para ver que os quatro rostos desenham.
 */
import * as THREE from 'three';
import { CHEFE_IDS, CHEFES } from '../../src/data/chefes';
import { montarRosto } from '../../src/render/chefesNovos';

const W = 1200;
const H = 360;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H);
renderer.setClearColor(0x1b1d24);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xffffff, 0x404050, 1.4));
const sol = new THREE.DirectionalLight(0xffffff, 1.6);
sol.position.set(2, 3, 4);
scene.add(sol);
const camera = new THREE.OrthographicCamera(-W / 200, W / 200, H / 200, -H / 200, 0.1, 50);
camera.position.set(0, 0.2, 10);
const nomes = document.getElementById('nomes')!;
const giro = Number(new URLSearchParams(location.search).get('giro') ?? '0.35');
CHEFE_IDS.forEach((id, i) => {
  const d = CHEFES[id];
  const r = 0.62;
  const cabeca = new THREE.Group();
  const pele = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 24), new THREE.MeshToonMaterial({ color: d.rosto.cores.pele }));
  cabeca.add(pele, montarRosto(d.rosto, r));
  cabeca.position.set(-4.5 + i * 3, -0.1, 0);
  cabeca.rotation.y = -giro;
  scene.add(cabeca);
  const n = document.createElement('span');
  n.textContent = `${d.nome} — ${d.titulo}`;
  nomes.appendChild(n);
});
renderer.render(scene, camera);

/** Para o smoke: quantas cores diferentes há em cada quarto da tela (um rosto desenhado tem muitas). */
(window as unknown as { __chefes: () => number[] }).__chefes = () => {
  const gl = renderer.getContext();
  const px = new Uint8Array(W * H * 4);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
  return CHEFE_IDS.map((_, i) => {
    const cores = new Set<number>();
    const x0 = Math.floor((i * W) / 4);
    for (let y = 0; y < H; y += 2)
      for (let x = x0; x < x0 + W / 4; x += 2) {
        const k = (y * W + x) * 4;
        cores.add(((px[k] >> 3) << 10) | ((px[k + 1] >> 3) << 5) | (px[k + 2] >> 3));
      }
    return cores.size;
  });
};
(window as unknown as { __chefesPronto: boolean }).__chefesPronto = true;
