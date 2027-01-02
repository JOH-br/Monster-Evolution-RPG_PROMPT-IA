import * as THREE from 'three';

/**
 * Fase 36: o caldeirão do Velho Tomo, onde se preparam as poções. Panela de ferro em três pés, brasa embaixo,
 * caldo verde que borbulha e um fio de vapor. Só formas simples, no estilo das outras peças da aldeia.
 */
export class Caldeirao {
  readonly group = new THREE.Group();
  private readonly bolhas: THREE.Mesh[] = [];
  private readonly vapor: THREE.Mesh[] = [];
  private readonly caldo: THREE.Mesh;
  private readonly brasa: THREE.Mesh;

  constructor() {
    const ferro = new THREE.MeshLambertMaterial({ color: 0x2f3238, flatShading: true });
    const borda = new THREE.MeshLambertMaterial({ color: 0x4a4e56, flatShading: true });
    // Panela: perfil torneado (barriga larga, boca mais estreita).
    const perfil = [
      [0.0, 0.0],
      [0.38, 0.04],
      [0.56, 0.22],
      [0.6, 0.42],
      [0.54, 0.62],
      [0.48, 0.7],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const panela = new THREE.Mesh(new THREE.LatheGeometry(perfil, 12), ferro);
    panela.position.y = 0.32;
    panela.castShadow = true;
    const aro = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.05, 6, 14), borda);
    aro.rotation.x = Math.PI / 2;
    aro.position.y = 1.02;
    this.group.add(panela, aro);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const pe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.42, 5), ferro);
      pe.position.set(Math.cos(a) * 0.4, 0.2, Math.sin(a) * 0.4);
      pe.rotation.z = Math.cos(a) * 0.18;
      pe.rotation.x = -Math.sin(a) * 0.18;
      this.group.add(pe);
    }
    // Alças nos lados.
    for (const lado of [-1, 1]) {
      const alca = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 5, 10, Math.PI), borda);
      alca.position.set(lado * 0.6, 0.86, 0);
      alca.rotation.set(0, Math.PI / 2, lado > 0 ? -Math.PI / 2 : Math.PI / 2);
      this.group.add(alca);
    }
    this.caldo = new THREE.Mesh(new THREE.CircleGeometry(0.46, 14), new THREE.MeshBasicMaterial({ color: 0x5fd86a }));
    this.caldo.rotation.x = -Math.PI / 2;
    this.caldo.position.y = 0.96;
    this.group.add(this.caldo);
    const bolha = new THREE.SphereGeometry(0.06, 6, 4);
    const matBolha = new THREE.MeshBasicMaterial({ color: 0xa8ffb0 });
    for (let i = 0; i < 5; i++) {
      const b = new THREE.Mesh(bolha, matBolha);
      this.bolhas.push(b);
      this.group.add(b);
    }
    const nuvem = new THREE.IcosahedronGeometry(0.14, 0);
    const matVapor = new THREE.MeshBasicMaterial({ color: 0xe8fff0, transparent: true, opacity: 0.35, depthWrite: false });
    for (let i = 0; i < 4; i++) {
      const v = new THREE.Mesh(nuvem, matVapor);
      this.vapor.push(v);
      this.group.add(v);
    }
    this.brasa = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), new THREE.MeshBasicMaterial({ color: 0xff6a2a }));
    this.brasa.position.y = 0.12;
    this.brasa.scale.set(1.4, 0.5, 1.4);
    this.group.add(this.brasa);
    this.group.name = 'caldeirao';
  }

  animate(t: number): void {
    this.bolhas.forEach((b, i) => {
      const f = (t * 0.7 + i * 0.37) % 1;
      const a = i * 2.4 + Math.floor(t * 0.7 + i * 0.37) * 1.3;
      b.position.set(Math.cos(a) * 0.25, 0.97 + f * 0.08, Math.sin(a) * 0.25);
      b.scale.setScalar(f < 0.85 ? 0.5 + f : (1 - f) * 8);
    });
    this.vapor.forEach((v, i) => {
      const f = (t * 0.25 + i / this.vapor.length) % 1;
      v.position.set(Math.sin(t * 0.8 + i) * 0.12, 1.1 + f * 1.1, Math.cos(t * 0.6 + i) * 0.12);
      v.scale.setScalar(0.6 + f * 1.4);
    });
    this.caldo.position.y = 0.96 + Math.sin(t * 3) * 0.008;
    const k = 1 + Math.sin(t * 9) * 0.08;
    this.brasa.scale.set(1.4 * k, 0.5, 1.4 * k);
  }
}
