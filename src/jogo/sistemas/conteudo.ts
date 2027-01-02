import { CREATURES } from '../../data/bosses';
import { LORE } from '../../data/lore';
import {
  COMPANHEIRO,
  companheiroAlvejavel,
  ferirCompanheiro,
  NECESSIDADE_LABEL,
  necessidadeDe,
  passoCompanheiro,
  sincronizarNivel,
  vitoriaDoCompanheiro,
} from '../../systems/companheiro';
import { modificadoresDeEfeito } from '../../systems/culinaria';
import { aparenciaIgual, detalhesVisuais } from '../../systems/aparencia';
import { rollHit } from '../../systems/combat';
import { isDown } from '../../systems/coop';
import type { Aparencia, Companheiro, Necessidade } from '../../systems/extrasState';
import { passoCena, type PoseCena } from '../../systems/historia';
import { desbloquearLore, loreCheck } from '../../systems/lore';
import { ENTRADAS_MASMORRA } from '../../data/lugares31';
import { dayOf } from '../../systems/training';
import { SculptCreature } from '../../render/sculpt/sculptCreature';
import { el } from '../../ui/dom';
import type { Game } from '../../game';
import type { SistemaDoJogo } from '../sistema';

import { t as tr } from '../../i18n';
/**
 * Conteúdo da v4 (fases 36 a 38) a cada quadro: prévia 3D da aparência, companheiro no campo (modelo, HUD, seguir
 * e lutar), selvagens que pedem ajuda, efeitos das comidas, páginas de lore, câmera das cenas, regras do desafio da
 * semana e o relógio da corrida de chefes. As decisões ficam em src/systems; aqui só se liga ao jogo.
 */

const ICONE_NECESSIDADE: Record<Necessidade, string> = { ferido: '🩹', faminto: '🍖', sedento: '💧' };

interface ModeloCompanheiro {
  uid: number;
  modelo: SculptCreature;
  tag: HTMLElement;
  facing: number;
  mordidaT: number;
  hpVisto: number;
}

export function conteudo(): SistemaDoJogo<Game> {
  let comp: ModeloCompanheiro | null = null;
  let hud: HTMLElement | null = null;
  let hudT = 0;
  let loreT = 0;
  let nivelT = 0;
  // Prévia da aparência: o rascunho que está no herói agora (null = o salvo).
  let previaAberta = false;
  let previaVista: Aparencia | null = null;
  let previaT = 0;
  let orbita = 0;
  // Fala da cena: a última mostrada.
  let tomadaVista = -1;
  // Regras do desafio: a vida no quadro anterior.
  let hpAntes: number | null = null;
  const necessitados = new Map<number, Necessidade>();
  let necT = 0;

  const tirarCompanheiro = (jogo: Game) => {
    if (!comp) return;
    jogo.gfx.scene.remove(comp.modelo.root);
    comp.modelo.dispose();
    jogo.overlay.remove('companheiro');
    comp = null;
  };

  const porCompanheiro = (jogo: Game, c: Companheiro) => {
    tirarCompanheiro(jogo);
    // O rosto vem do genoma e da semente do próprio selvagem: cada companheiro tem a sua cara (ARTE, faceGenome).
    const modelo = new SculptCreature({ ...c.genoma, faceSeed: c.semente }, { role: 'wild' });
    modelo.root.name = `companheiro-${c.uid}`;
    modelo.root.scale.setScalar(CREATURES[c.especie].size);
    jogo.gfx.scene.add(modelo.root);
    const tag = el('div', { class: 'wild-tag comp-tag' }, el('span', { class: 'wild-name' }, `💗 ${c.nome}`));
    jogo.overlay.set('companheiro', tag, 30);
    comp = { uid: c.uid, modelo, tag, facing: 0, mordidaT: 0, hpVisto: c.hp };
  };

  const limparNecessitados = (jogo: Game) => {
    for (const id of necessitados.keys()) jogo.overlay.remove(`need-${id}`);
    necessitados.clear();
  };

  const atualizarHud = (jogo: Game, c: Companheiro | null) => {
    if (!hud) return;
    const mostra = !!c && jogo.mode === 'playing' && !!jogo.session;
    hud.classList.toggle('hidden', !mostra);
    if (!mostra || !c) return;
    const estado =
      c.estado === 'desmaiado'
        ? tr('jogo.conteudo.atualizarHud.desmaiado_volta_s', { n: Math.ceil(c.desmaioT) })
        : c.estado === 'luta'
          ? 'lutando'
          : 'seguindo';
    const pct = Math.max(0, Math.min(100, (c.hp / c.maxHp) * 100));
    hud.replaceChildren(
      el('div', {}, el('b', {}, c.nome), ` Nv ${c.nivel}`),
      el(
        'div',
        { class: 'v4-meter', role: 'meter', 'aria-valuenow': String(Math.round(pct)), 'aria-valuemin': '0', 'aria-valuemax': '100' },
        el('span', { style: `width:${pct.toFixed(0)}%` }),
      ),
      el('small', {}, `${Math.ceil(c.hp)}/${c.maxHp} · ${estado}`),
    );
  };

  /** O companheiro anda, luta e apanha; o modelo segue. */
  const passoDoCompanheiro = (jogo: Game, dt: number, jogando: boolean) => {
    const s = jogo.session;
    const c = s?.extras.companheiro ?? null;
    if (!s || !c || jogo.net?.joined) {
      tirarCompanheiro(jogo);
      return;
    }
    if (!comp || comp.uid !== c.uid) porCompanheiro(jogo, c);
    const m = comp!;
    const p = jogo.p1.body;
    let andou = 0;
    if (jogando) {
      nivelT -= dt;
      if (nivelT <= 0) {
        nivelT = 1;
        sincronizarNivel(c, s.monster.level);
      }
      const travado = jogo.p1.lock && jogo.p1.lock.mode !== 'morto' ? jogo.p1.lock.id : null;
      const inimigos = jogo.combat.inRadius(p.x, p.z, COMPANHEIRO.coleira + 4).map((w) => ({
        id: w.id,
        x: w.x,
        z: w.z,
        hostil: CREATURES[w.species].temperament === 'agressivo' || w.angry > 0,
        vivo: w.mode !== 'morto',
        mordendoJogador: w.mode === 'preparar' && Math.hypot(w.x - p.x, w.z - p.z) < 3,
      }));
      const estavaDesmaiado = c.estado === 'desmaiado';
      const r = passoCompanheiro(c, { px: p.x, pz: p.z, dt, velocidade: Math.max(3, p.walkSpeed), inimigos, travado, sorte: Math.random() });
      andou = r.andou;
      if (r.voltou && estavaDesmaiado) jogo.toast(tr('jogo.conteudo.passoDoCompanheiro.levantou_voltou_seu_lado', { nome: c.nome }), 'info');
      if (r.mordida) {
        const w = jogo.combat.find(r.mordida.alvo);
        if (w && w.mode !== 'morto') {
          m.modelo.attack();
          const hit = rollHit(r.mordida.dano, w.defense, 1, 0.08, jogo.hitRng);
          jogo.combat.hit(w, hit, { fromX: c.x, fromZ: c.z, knock: 1.6 }, 0);
          // O golpe pode derrubar (o estado muda dentro do hit).
          const caiu = (w.mode as string) === 'morto' || !jogo.combat.find(w.id);
          if (caiu) vitoriaDoCompanheiro(c);
        }
      }
      // Quem o companheiro enfrenta morde de volta (os selvagens miram o jogador; aqui o companheiro também apanha).
      m.mordidaT -= dt;
      if (companheiroAlvejavel(c) && c.alvo !== null && m.mordidaT <= 0) {
        const w = jogo.combat.find(c.alvo);
        if (w && w.mode !== 'morto' && Math.hypot(w.x - c.x, w.z - c.z) < COMPANHEIRO.alcance + 0.4) {
          m.mordidaT = 1.7;
          m.modelo.hurt();
          if (ferirCompanheiro(c, w.attack * 0.6))
            jogo.toast(tr('jogo.conteudo.passoDoCompanheiro.desmaiou_volta_s', { nome: c.nome, desmaio: COMPANHEIRO.desmaio }), 'warn');
        }
      }
    }
    const y = jogo.world.heightAt(c.x, c.z);
    const dx = c.x - m.modelo.root.position.x;
    const dz = c.z - m.modelo.root.position.z;
    if (Math.hypot(dx, dz) > 0.01) m.facing = Math.atan2(dx, dz);
    const alvo = c.alvo !== null ? jogo.combat.find(c.alvo) : null;
    if (alvo) m.facing = Math.atan2(alvo.x - c.x, alvo.z - c.z);
    m.modelo.root.position.set(c.x, Math.max(y, jogo.world.waterLevel - 0.3), c.z);
    m.modelo.root.rotation.y = m.facing;
    const vel = dt > 0 ? andou / dt : 0;
    const d = Math.hypot(c.x - p.x, c.z - p.z);
    m.modelo.animate(jogando ? dt : 0, {
      speedNorm: Math.min(2, vel / 3.2),
      grounded: true,
      swimming: y < jogo.world.waterLevel - 0.2,
      landed: false,
      far: Math.hypot(c.x - jogo.gfx.camera.position.x, c.z - jogo.gfx.camera.position.z) > 45,
      look: alvo ? { x: alvo.x, y: jogo.world.heightAt(alvo.x, alvo.z) + 0.8, z: alvo.z } : d < 6 ? { x: p.x, y: p.y + 0.9, z: p.z } : null,
      mood: c.estado === 'luta' ? 'bravo' : c.hp < c.maxHp * 0.3 ? 'triste' : 'feliz',
      fainted: c.estado === 'desmaiado',
    });
    jogo.overlay.move('companheiro', c.x, y + 1.6 * CREATURES[c.especie].size + 0.6, c.z);
    hudT -= dt;
    if (hudT <= 0 || Math.abs(m.hpVisto - c.hp) >= 1) {
      hudT = 0.25;
      m.hpVisto = c.hp;
      atualizarHud(jogo, c);
    }
  };

  /** Selvagens que pedem ajuda: um ícone em cima (ferido, com fome, com sede) e o passo mais lento. */
  const passoDosNecessitados = (jogo: Game, dt: number) => {
    necT -= dt;
    const s = jogo.session;
    if (necT > 0 && s) {
      for (const id of necessitados.keys()) {
        const w = jogo.combat.find(id);
        if (w) jogo.overlay.move(`need-${id}`, w.x, jogo.world.heightAt(w.x, w.z) + 1.9 * CREATURES[w.species].size + 0.9, w.z);
      }
      return;
    }
    necT = 0.5;
    if (!s || jogo.rift || jogo.fight || jogo.sandbox) {
      limparNecessitados(jogo);
      return;
    }
    const dia = dayOf(s.clock);
    const p = jogo.p1.body;
    const agora = new Set<number>();
    for (const w of jogo.combat.inRadius(p.x, p.z, 28)) {
      if (w.boss || w.elite || w.mode === 'morto' || w.angry > 0) continue;
      const n = necessidadeDe(w.id, dia);
      if (!n) continue;
      agora.add(w.id);
      if (necessitados.get(w.id) === n) continue;
      necessitados.set(w.id, n);
      // Quem precisa de ajuda quase não sai do lugar: ferido manca, com fome ou sede anda devagar.
      w.speedMult = Math.min(w.speedMult, n === 'ferido' ? 0.15 : 0.3);
      jogo.overlay.set(
        `need-${w.id}`,
        el('span', { class: 'need-tag', title: NECESSIDADE_LABEL[n], 'aria-label': NECESSIDADE_LABEL[n] }, ICONE_NECESSIDADE[n]),
        28,
      );
    }
    for (const id of [...necessitados.keys()])
      if (!agora.has(id)) {
        jogo.overlay.remove(`need-${id}`);
        necessitados.delete(id);
      }
  };

  /** Regeneração e olho-de-coruja; a fome, a energia, o pulo e o nado ficam no movimento (heroi.ts). */
  const passoDosEfeitos = (jogo: Game, dt: number, jogando: boolean) => {
    const s = jogo.session;
    if (!s || !s.buffs.length) return;
    const m = modificadoresDeEfeito(s);
    const regra = jogo.conteudo.modoFenda?.regra;
    if (jogando && m.regen > 0 && !isDown(jogo.p1.downState) && s.monster.hp > 0 && (regra?.cura ?? 1) > 0)
      s.monster.hp = Math.min(s.monster.maxHp, s.monster.hp + m.regen * dt);
    if (m.visaoNoturna) jogo.gfx.clarearNoite(1.25);
  };

  /** Desafio da semana: sem cura, vida perdida, desmaio e selvagens velozes. */
  const passoDoDesafio = (jogo: Game) => {
    const modo = jogo.conteudo.modoFenda;
    const s = jogo.session;
    if (!modo || !s || !jogo.rift) {
      hpAntes = null;
      return;
    }
    const m = s.monster;
    if (hpAntes !== null) {
      if (m.hp < hpAntes) modo.vidaPerdida += hpAntes - m.hp;
      else if (m.hp > hpAntes && modo.regra && modo.regra.cura < 1) m.hp = hpAntes + (m.hp - hpAntes) * modo.regra.cura;
    }
    hpAntes = m.hp;
    if (isDown(jogo.p1.downState) || m.hp <= 0) modo.desmaiou = true;
    const vel = modo.regra?.velocidadeSelvagem ?? 1;
    if (vel !== 1)
      for (const id of jogo.rift.ids) {
        const w = jogo.combat.find(id);
        if (w && !w.boss && w.speedMult < vel) w.speedMult = vel;
      }
  };

  /** Corrida de chefes: o relógio de cada luta e o fim dela. */
  const passoDaCorrida = (jogo: Game, dt: number, jogando: boolean) => {
    const k = jogo.conteudo.corrida;
    const s = jogo.session;
    if (!k || !s) return;
    if (jogando && k.lutando) k.t += dt;
    if (k.lutando && !jogo.fight) {
      const venceu = (s.world.bossWins[k.lutando] ?? 0) > k.vitoriasAntes;
      jogo.fimDaLutaDaCorrida(venceu);
    }
  };

  /** Câmera das cenas: a pose vem de systems/historia; a altura é sobre o chão. */
  const passoDaCena = (jogo: Game, dt: number) => {
    const c = jogo.conteudo.cena;
    if (!c) {
      tomadaVista = -1;
      return;
    }
    const tela = jogo.conteudo.telas.cena;
    if (jogo.openMenu !== tela) {
      // Esc fechou a tela: vale como pular.
      jogo.terminarCena();
      return;
    }
    const pose: PoseCena = passoCena(c.run, dt);
    const cam = jogo.gfx.camera;
    const [cx, cy, cz] = pose.cam;
    const [ax, ay, az] = pose.alvo;
    cam.position.set(cx, Math.max(jogo.world.heightAt(cx, cz), jogo.world.waterLevel) + cy, cz);
    cam.lookAt(ax, Math.max(jogo.world.heightAt(ax, az), jogo.world.waterLevel) + ay, az);
    if (pose.tomada !== tomadaVista) {
      tomadaVista = pose.tomada;
      if (pose.fala) {
        tela.mostrarFala(jogo.nomeDoFalante(pose.fala.quem), pose.fala.texto);
        const quem = pose.fala.quem;
        if (quem !== 'eco' && quem !== 'narrador') jogo.falarComVoz(quem, pose.fala.texto);
      } else tela.mostrarFala('', '');
    }
    // Tremor sacode a câmera; clarão começa forte e some; escurecer e aurora crescem na tomada.
    if (pose.efeito === 'tremor' && !jogo.settings.access.reduceMotion) {
      const k = 0.22 * (1 - pose.fase * 0.7);
      cam.position.x += (Math.random() - 0.5) * k;
      cam.position.y += (Math.random() - 0.5) * k;
    }
    tela.efeito(pose.efeito, pose.efeito === 'clarao' ? 1 - pose.fase : pose.fase);
    if (pose.fim) jogo.terminarCena();
  };

  /** Editor de aparência aberto: o rascunho vai para o herói e a câmera olha o monstro de frente. */
  const passoDaPrevia = (jogo: Game, dt: number) => {
    const tela = jogo.conteudo.aparenciaTela;
    const s = jogo.session;
    const aberta = !!s && jogo.openMenu === tela && tela.visible;
    if (!aberta) {
      if (previaAberta && s) jogo.aplicarAparenciaNoHeroi(jogo.p1, s.extras.aparencia);
      previaAberta = false;
      return;
    }
    if (!previaAberta) {
      previaAberta = true;
      previaVista = s.extras.aparencia;
      previaT = 0;
      orbita = 0;
    }
    previaT -= dt;
    if (previaT <= 0) {
      previaT = 0.15;
      const r = tela.atual;
      if (!aparenciaIgual(r, previaVista)) {
        previaVista = structuredClone(r);
        jogo.aplicarAparenciaNoHeroi(jogo.p1, r);
      }
    }
    orbita += dt * 0.35;
    const p = jogo.p1.body;
    const h = jogo.p1.model.root.scale.y || 1;
    // Na frente do monstro, um pouco para o lado: ele fica na metade esquerda da tela, o painel na direita.
    const a = p.facing + 0.5 + Math.sin(orbita) * 0.35;
    const dist = 3.4 * Math.max(0.8, h);
    const cam = jogo.gfx.camera;
    cam.position.set(p.x + Math.sin(a) * dist, p.y + 1.5 * h, p.z + Math.cos(a) * dist);
    // O alvo fica à direita do monstro (visto da câmera): ele aparece na metade esquerda, longe do painel.
    const dx = -Math.sin(a);
    const dz = -Math.cos(a);
    const lado = 1.25 * Math.max(0.8, h);
    cam.lookAt(p.x - dz * lado, p.y + 0.8 * h, p.z + dx * lado);
  };

  return {
    id: 'conteudo',
    init(jogo) {
      jogo.montarConteudo();
      hud = el('div', { class: 'comp-hud hidden', 'aria-live': 'polite', 'data-hud': 'companheiro' });
      jogo.hud.root.append(hud);
    },
    update(jogo, dt, q) {
      jogo.conteudo.caldeirao.animate(jogo.time);
      const s = jogo.session;
      if (!s) {
        tirarCompanheiro(jogo);
        atualizarHud(jogo, null);
        return;
      }
      passoDaPrevia(jogo, dt);
      passoDaCena(jogo, dt);
      passoDoCompanheiro(jogo, q.simDt, q.jogando);
      if (!s.extras.companheiro) atualizarHud(jogo, null);
      passoDosNecessitados(jogo, dt);
      passoDosEfeitos(jogo, q.simDt, q.jogando);
      passoDoDesafio(jogo);
      passoDaCorrida(jogo, q.simDt, q.jogando);
      if (q.jogando) {
        loreT -= dt;
        if (loreT <= 0) {
          loreT = 1;
          // Páginas de masmorra: a porta de qualquer masmorra e a boca da caverna do eco (as salas de dentro ficam com o MAPA).
          const p = jogo.p1.body;
          const porta = Object.values(ENTRADAS_MASMORRA).find((e) => Math.hypot(e.x - p.x, e.z - p.z) < e.raio + 2);
          const eventos = porta ? [desbloquearLore(s, 'masmorra:porta'), porta.id === 'fendaVentos' ? desbloquearLore(s, 'masmorra:eco') : null] : [];
          for (const d of [...loreCheck(s), ...eventos.filter((x) => x !== null)]) {
            jogo.toast(
              tr('jogo.conteudo.conteudo.pagina_nova_diario_lore', { dTitulo: d.titulo, valor: d.receita ? tr('jogo.conteudo.conteudo.receita') : '' }),
              'info',
            );
            jogo.count('lore');
            if (s.extras.lore.length >= LORE.length) jogo.count('loreCompleto');
          }
        }
      }
    },
    aoEntrarNoMundo(jogo) {
      const s = jogo.session;
      if (!s) return;
      jogo.mesclarPlacarDoSave(s);
      jogo.conteudo.modoFenda = null;
      jogo.conteudo.corrida = null;
      jogo.conteudo.cena = null;
      jogo.p1.model.setAparencia(s.extras.aparencia ? detalhesVisuais(s.extras.aparencia) : null);
      hpAntes = null;
      loreT = 2;
    },
    aoSairDoMundo(jogo) {
      // O herói volta ao lugar de antes da cena (o save guarda a posição) e nada fica pela metade.
      if (jogo.conteudo.cena) jogo.terminarCena();
      jogo.conteudo.fala?.parar();
      jogo.conteudo.modoFenda = null;
      jogo.conteudo.corrida = null;
      tirarCompanheiro(jogo);
      limparNecessitados(jogo);
      atualizarHud(jogo, null);
      jogo.p1.model.setAparencia(null);
    },
    dispose(jogo) {
      tirarCompanheiro(jogo);
      hud?.remove();
    },
  };
}
