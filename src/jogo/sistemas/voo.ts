import type * as THREE from 'three';
import type { Game } from '../../game';
import type { Hero } from '../../hero';
import type { SistemaDoJogo } from '../sistema';
import { estaVoando, ventoDoVoo, type EventoVoo } from '../../systems/flight';
import { CameraVoo } from '../../entities/cameraVoo';
import { CorrentesVisual, RastrosDeVoo } from '../../render/vooVisual';
import { wrapAngle } from '../../core/math';
import type { Prop } from '../../world/props';
import { pesoDoPasso, superficieDoPasso } from './audio';

import { t } from '../../i18n';
/** Pouso abaixo desta velocidade vertical (m/s, para baixo) é suave: passo leve em vez do baque. */
const POUSO_SUAVE = -2.5;
/** Intervalo mínimo entre dois sons de asa (s): a batida vem a cada 0,42 s e soaria como metralhadora. */
const INTERVALO_ASA = 0.8;
/** Intervalo mínimo entre dois avisos iguais de voo bloqueado (s); um motivo novo avisa na hora. */
const INTERVALO_AVISO = 2;
/** Raio (m) em que as colunas de ar dos pilares são desenhadas. */
const RAIO_COLUNAS = 70;
/** Inclinação máxima do modelo na curva, voando (rad). */
const INCLINACAO_MAX = 0.35;
/** Poeira do chão na decolagem e no pouso. */
const COR_POEIRA = 0xe8dcc0;

/** Estado do voo de um herói neste aparelho: câmera, giro, inclinação e avisos. */
interface VooDoHeroi {
  camera: CameraVoo;
  rastros: RastrosDeVoo;
  facingAntes: number;
  giro: number;
  inclinacao: number;
  ultimaAsa: number;
  ultimoAviso: number;
  /** Texto do último aviso: só o mesmo aviso repetido espera o intervalo. */
  textoDoAviso: string;
}

/**
 * Voo (fase 30) no jogo, por quadro: consome os eventos do passo de voo de cada jogador desta tela
 * (som, poeira, avisos), ajusta a câmera de voo (distância, ângulo, campo de visão e rolagem, sem
 * rolagem nem campo extra com "Reduzir movimento"), inclina o modelo na curva, liga o botão de voo
 * do toque, desenha as colunas de ar dos pilares de vento e os rastros nas pontas das asas, e deixa
 * em `h.ventoDoVoo` o vento do voo para o som.
 *
 * Roda depois de `poseHero`: a rolagem da câmera entra depois do `lookAt` do mesmo quadro, e a
 * inclinação do modelo depois de `poseHero` zerá-la. Distância e ângulo entram no `CameraRig` e valem
 * a partir do quadro seguinte (o rig já suaviza).
 */
export function sistemaDeVoo(): SistemaDoJogo<Game> {
  const porHeroi = new Map<Hero, VooDoHeroi>();
  /** Campo de visão de cada câmera antes do voo mexer nele. */
  const fovBase = new WeakMap<THREE.PerspectiveCamera, number>();
  const correntes = new CorrentesVisual();
  const pilares: Prop[] = [];
  let tempoPilares = 0;
  let relogio = 0;

  const estadoDe = (jogo: Game, h: Hero): VooDoHeroi => {
    let v = porHeroi.get(h);
    if (!v) {
      v = {
        camera: new CameraVoo(),
        rastros: new RastrosDeVoo(0xeaf6ff),
        facingAntes: h.body.facing,
        giro: 0,
        inclinacao: 0,
        ultimaAsa: -9,
        ultimoAviso: -9,
        textoDoAviso: '',
      };
      jogo.gfx.scene.add(v.rastros.group);
      porHeroi.set(h, v);
    }
    return v;
  };

  const esquecer = (jogo: Game, h: Hero): void => {
    const v = porHeroi.get(h);
    if (!v) return;
    v.rastros.dispose();
    jogo.gfx.scene.remove(v.rastros.group);
    porHeroi.delete(h);
  };

  /** Volta a câmera e o rig ao normal (fora do jogo ou saindo do mundo). */
  const neutralizar = (jogo: Game, h: Hero): void => {
    h.rig.distanciaExtra = 0;
    h.rig.pitchExtra = 0;
    h.rig.taxaVertical = 14;
    const cam = h === jogo.p1 ? jogo.gfx.camera : h.camera;
    const base = cam ? fovBase.get(cam) : undefined;
    if (cam && base !== undefined && cam.fov !== base) {
      cam.fov = base;
      cam.updateProjectionMatrix();
    }
    h.ventoDoVoo = 0;
  };

  const eventos = (jogo: Game, h: Hero, v: VooDoHeroi, lista: readonly EventoVoo[]): void => {
    const p = h.body;
    const chao = jogo.world.heightAt(p.x, p.z);
    const asa = (): void => {
      if (relogio - v.ultimaAsa < INTERVALO_ASA) return;
      v.ultimaAsa = relogio;
      jogo.audio.flap();
    };
    for (const e of lista) {
      if (e === 'decolou') {
        asa();
        jogo.combat.effects.ring(p.x, chao + 0.05, p.z, 1.6, COR_POEIRA, 0.45);
      } else if (e === 'batida' || e === 'voltouASubir' || e === 'entrouNaCorrente') {
        asa();
      } else if (e === 'semFolego') {
        jogo.audio.denied();
        jogo.overlay.float(t('jogo.voo.eventos.sem_folego'), 'float-bad', p.x, p.y + 2 * h.stageScale, p.z, 0.9);
      } else if (e === 'pousou') {
        // O baque forte (`landed`) já soa em playMovementSounds; aqui só o pouso suave ganha o passo leve.
        if (p.impactoVz > POUSO_SUAVE) jogo.audio.passo(superficieDoPasso(jogo, h), { peso: pesoDoPasso(h) * 0.6 });
        jogo.combat.effects.ring(p.x, chao + 0.05, p.z, p.impactoVz > POUSO_SUAVE ? 0.9 : 1.5, COR_POEIRA, 0.35);
      } else if (e === 'bloqueado') {
        jogo.audio.denied();
        if (h.vooMotivo && (h.vooMotivo !== v.textoDoAviso || relogio - v.ultimoAviso >= INTERVALO_AVISO)) {
          v.ultimoAviso = relogio;
          v.textoDoAviso = h.vooMotivo;
          jogo.toast(h.vooMotivo, 'info', h);
        }
      }
    }
  };

  return {
    id: 'voo',

    init(jogo) {
      jogo.gfx.scene.add(correntes.points);
      correntes.points.visible = false;
    },

    update(jogo, dt, quadro) {
      relogio += dt;
      const reduzir = jogo.settings.access.reduceMotion;
      const p1 = jogo.p1;
      // Pausado ou num menu o mundo continua na tela: tudo segue igual, só sem novos eventos.
      const noMundo = !!p1.session && jogo.mode !== 'title' && jogo.mode !== 'creating';
      correntes.points.visible = noMundo;
      if (!noMundo) {
        for (const h of [...porHeroi.keys()]) {
          neutralizar(jogo, h);
          porHeroi.get(h)?.rastros.update(false, 0, 0, 0, 0, 0);
        }
        return;
      }

      // Colunas de ar dos pilares de vento em volta do J1.
      tempoPilares -= dt;
      if (tempoPilares <= 0) {
        tempoPilares = 0.5;
        correntes.setPilares(jogo.grid.perto(p1.body.x, p1.body.z, RAIO_COLUNAS, pilares), p1.body.x, p1.body.z);
      }
      correntes.update(quadro.congelado ? 0 : dt, reduzir, p1.body.flight.naCorrente ? { x: p1.body.x, z: p1.body.z } : null);

      const tela = jogo.screens;
      for (const h of [...porHeroi.keys()]) if (!tela.includes(h)) esquecer(jogo, h);
      for (const h of tela) {
        const p = h.body;
        const v = estadoDe(jogo, h);
        const voando = estaVoando(p.flight.estado);

        // Eventos do último passo: consumidos uma vez (parado, o passo não roda e não os renova).
        if (p.vooEventos.length) {
          if (quadro.jogando && !quadro.congelado) eventos(jogo, h, v, p.vooEventos);
          p.vooEventos = [];
        }

        // Giro (rad/s) pela mudança de rumo, suavizado: inclina o modelo e a câmera na curva.
        if (dt > 0 && !quadro.congelado) v.giro += (wrapAngle(p.facing - v.facingAntes) / dt - v.giro) * Math.min(1, dt * 10);
        v.facingAntes = p.facing;
        const alvoInclinacao = voando ? Math.max(-INCLINACAO_MAX, Math.min(INCLINACAO_MAX, -v.giro * 0.08)) : 0;
        v.inclinacao += (alvoInclinacao - v.inclinacao) * Math.min(1, dt * 6);
        h.model.root.rotation.z = v.inclinacao;

        // Câmera de voo.
        const aj = v.camera.passo(dt, { voando, velocidade: p.speed, giro: v.giro, reduzir });
        h.rig.distanciaExtra = aj.distancia;
        h.rig.pitchExtra = aj.pitch;
        h.rig.taxaVertical = aj.taxaVertical;
        const cam = h === p1 ? jogo.gfx.camera : h.camera;
        if (cam) {
          if (!fovBase.has(cam)) fovBase.set(cam, cam.fov);
          const fov = fovBase.get(cam)! + aj.fov;
          if (Math.abs(cam.fov - fov) > 0.01) {
            cam.fov = fov;
            cam.updateProjectionMatrix();
          }
          if (aj.rolagem) cam.rotateZ(aj.rolagem);
        }

        // Rastros nas pontas das asas acima de 6 m/s (desligados com "Reduzir movimento").
        v.rastros.update(voando && p.speed > 6 && !reduzir, p.x, p.y + 1.1 * h.stageScale, p.z, p.facing, 1.3 * h.stageScale);
        h.ventoDoVoo = ventoDoVoo(p.speed, voando);

        if (h === p1) {
          jogo.input.touch.setVoo({
            pode: p.flightAllowed,
            voando,
            folego: p.flight.folego / Math.max(0.1, p.flightCapacity),
            corrente: !!p.flight.naCorrente,
            noChao: p.grounded,
          });
        }
      }
    },

    aoSairDoMundo(jogo) {
      for (const h of [...porHeroi.keys()]) {
        neutralizar(jogo, h);
        esquecer(jogo, h);
      }
      correntes.setPilares([], 0, 0);
      correntes.update(0, false, null);
      correntes.points.visible = false;
    },

    dispose(jogo) {
      for (const h of [...porHeroi.keys()]) esquecer(jogo, h);
      jogo.gfx.scene.remove(correntes.points);
      correntes.dispose();
    },
  };
}
