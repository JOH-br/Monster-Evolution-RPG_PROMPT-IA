import type { Telegraph } from '../systems/boss';
import { ligarClipesDeCombate2 } from '../render/sculpt/animCombate2';
import * as THREE from 'three';
import { ELEMENTS } from '../data/elements';
import { BOSSES, CREATURES, type CreatureId } from '../data/bosses';
import { CHEFE_IDS, CHEFES, RUNA_DA_MASMORRA, type ChefeId } from '../data/chefes';
import { JANELAS, passoDe } from '../data/combate2';
import { PAPEIS, type PapelId } from '../data/papeis';
import { INVESTIDA, type SpellDef } from '../data/spells';
import { GEAR_BAG, RARITIES } from '../data/gear';
import type { MasmorraId } from '../data/lugares31';
import { runeId, type ItemId } from '../data/items';
import { MAX_WILDS, sizeOf } from '../combatScene';
import { CenaChefeNovo } from '../render/chefesNovos';
import { SculptCreature } from '../render/sculpt/sculptCreature';
import { composicaoPorNivel, criarBando, ctxDoMembro, danoDevolvido, golpeNoEscudeiro, passoBando, type Bando, type Membro } from '../systems/bando';
import { baseMods } from '../systems/body';
import {
  alvejavel,
  dentroDaMarca,
  exposto,
  golpeDe,
  golpeNoChefe,
  iniciarLuta,
  marcaDoGolpe,
  passoChefe,
  registrarVitoria,
  responderImpacto,
  type LutaChefe,
  type MarcaDoGolpe,
} from '../systems/chefes';
import { critChance, meleePower, rollHit, TRAINING, type Hit } from '../systems/combat';
import { jogadorAlcancaAlvo } from '../systems/flight';
import {
  comandar,
  duracao,
  escalaTempo,
  gastarContra,
  hitstopDe,
  novoLutador,
  resolverImpacto,
  type Comando,
  type Lutador,
  type ResultadoDefesa,
} from '../systems/combate2';
import { coopBossMult } from '../systems/coop';
import { emitirCombate2, heroi, selvagem, type DefesaGolpe, type EventoCombate2 } from '../systems/eventosCombate';
import { gearName, rollGear } from '../systems/gear';
import { aplicarReacao, novoRegistro, passoCampos, reacaoOuCombo, registrarReacao, type CampoAtivo, type RegistroMarcas } from '../systems/reacoes';
import { effectiveStats } from '../systems/session';
import { applyEffect, BITE_RANGE, hasAffix, type WildContext, type WildState } from '../systems/wild';
import type { Combo } from '../systems/status';
import { Hero } from '../hero';
import type { Game } from '../game';

import { t as tr } from '../i18n';
/** A luta de um chefe novo na cena: as regras (LutaChefe), o selvagem que o representa e o que vai por cima. */
export interface LutaNova {
  luta: LutaChefe;
  wildId: number;
  /** Centro da arena (mundo) e o raio. */
  cx: number;
  cz: number;
  /** A marca do golpe em andamento (fixada no aviso) e quanto tempo o aviso tinha. */
  marca: MarcaDoGolpe | null;
  avisoMs: number;
  cena: CenaChefeNovo;
  /** Reflexos da Lumiara (cópias translúcidas do modelo). */
  reflexos: SculptCreature[];
  /** Quem bateu por último (recebe a vitória). */
  ultimo: number;
}

/** Estado do Combate 2.0 no jogo (um por jogo). */
export interface EstadoC2 {
  /** Um lutador por herói (índice do jogador). */
  lutadores: Map<number, Lutador>;
  marcas: RegistroMarcas;
  campos: CampoAtivo[];
  bandos: Map<number, Bando>;
  /** Selvagem → bando. */
  bandoDe: Map<number, number>;
  proximoBando: number;
  /** Selvagens golpeados neste quadro (a cura do curandeiro é interrompida). */
  golpeados: Set<number>;
  /** Relógio do mundo (ms, com câmera lenta): marcas, campos e postura. */
  relogio: number;
  /** Relógio real (ms): hitstop e câmera lenta. */
  real: number;
  hitstopAte: number;
  /** Fase 27 (ARTE): desliga os clipes de combate dos corpos (ligarClipesDeCombate2). */
  desligarCorpos: (() => void) | null;
  lentaAte: number;
  lentaFator: number;
  /** O golpe que está para cair agora (combo ou ativa): postura, elemento e quem bateu. */
  golpeAtual: { postura: number; quebraGuarda: boolean; elemento: SpellDef['element'] | null; heroi: number; final?: boolean } | null;
  chefe: LutaNova | null;
  /** Avisos de nível já dados por arena (não repete a cada quadro). */
  avisados: Set<string>;
  /** Contagem para o depurador e os testes de jogo. */
  contagem: { aparos: number; guardas: number; esquivasPerfeitas: number; reacoes: number; combos: Record<string, number>; disparosAparados: number };
  ultimaReacao: string | null;
}

export function novoEstadoC2(): EstadoC2 {
  return {
    lutadores: new Map(),
    marcas: novoRegistro(),
    campos: [],
    bandos: new Map(),
    bandoDe: new Map(),
    proximoBando: 1,
    golpeados: new Set(),
    relogio: 0,
    real: 0,
    hitstopAte: 0,
    desligarCorpos: null,
    lentaAte: 0,
    lentaFator: 1,
    golpeAtual: null,
    chefe: null,
    avisados: new Set(),
    contagem: { aparos: 0, guardas: 0, esquivasPerfeitas: 0, reacoes: 0, combos: {}, disparosAparados: 0 },
    ultimaReacao: null,
  };
}

/** Chance de um selvagem que nasce sozinho chamar o bando (só os agressivos). */
export const CHANCE_BANDO = 0.3;
/** Poder de postura de uma ativa (os combos trazem a sua). */
const POSTURA_ATIVA = 8;

/**
 * Combate 2.0 ligado ao jogo (fase 32, onda de integração): combos leves e pesados no lugar da Investida,
 * aparar e esquiva perfeita contra mordidas, tiros e golpes de chefe, reações elementais, bandos com papéis e
 * os quatro chefes novos nas arenas do MAPA. O que roda a cada quadro fica no sistema `combate2`
 * (src/jogo/sistemas/combate2.ts); aqui ficam as ações e as respostas. Parte da classe Game.
 */
export class Combate2Part {
  /** O lutador do herói (criado na primeira vez, com o modo assistido e o "reduzir movimento" de agora). */
  lutadorDe(this: Game, h: Hero): Lutador {
    let l = this.c2.lutadores.get(h.index);
    if (!l) {
      l = novoLutador(heroi(h.index), { assistido: this.settings.access.assist, reduzirMovimento: this.settings.access.reduceMotion });
      l.agora = this.c2.real;
      this.c2.lutadores.set(h.index, l);
    }
    return l;
  }

  /** As configurações mudaram: o modo assistido troca as janelas, o "reduzir movimento" tira a câmera lenta. */
  ajustarLutadoresC2(this: Game): void {
    for (const l of this.c2.lutadores.values()) {
      l.assistido = this.settings.access.assist;
      l.reduzirMovimento = this.settings.access.reduceMotion;
    }
  }

  /** Um botão de combate (golpe leve, pesado, aparar, esquivar) vindo do teclado, do controle, do toque ou da rede. */
  comandarC2(this: Game, h: Hero, cmd: Comando): void {
    const s = h.session;
    if (!s) return;
    h.resting = false;
    // A esquiva precisa estar pronta: sem isso o relógio da esquiva perfeita correria sem o corpo sair do lugar.
    if (cmd === 'esquivar' && (h.dodgeCd > 0 || h.body.dashing)) return;
    const l = this.lutadorDe(h);
    const r = comandar(l, cmd);
    if (r.resultado === 'feito') {
      if (cmd === 'esquivar') this.esquivarC2(h);
      if (cmd === 'aparar') this.mostrarAparoC2(h);
    }
    this.tratarEventosC2(h, r.eventos);
  }

  /**
   * A esquiva de verdade (o salto e a invulnerabilidade) e a medida da esquiva perfeita. A regra é "a esquiva começou
   * até 130 ms antes do impacto": medida no começo da esquiva, contra as mordidas e os golpes de chefe que iam pegar
   * o herói. Medir só no impacto não serve: o salto tira o herói do alcance e a mordida nem sai.
   */
  esquivarC2(this: Game, h: Hero): void {
    this.dodge(h);
    const l = this.lutadorDe(h);
    const janela = (l.assistido ? JANELAS.assistido : JANELAS.normal).esquivaPerfeita;
    const p = h.body;
    const mordida = this.combat.wilds.find(
      (w) => w.mode === 'preparar' && w.windup * 1000 <= janela && Math.hypot(w.x - p.x, w.z - p.z) < BITE_RANGE + 0.4 + sizeOf(w) * 0.6,
    );
    if (mordida) {
      this.defenderC2(h, mordida, 'aparavel');
      return;
    }
    const n = this.c2.chefe;
    const w = n ? this.combat.find(n.wildId) : null;
    const g = n?.luta.golpe;
    if (n && w && g && g.falta <= janela && n.marca && dentroDaMarca(n.marca, p.x, p.z)) {
      const golpe = golpeDe(n.luta, g.id);
      const d = this.defenderC2(h, w, golpe.defesa);
      this.eventosDoChefeNovo(responderImpacto(n.luta, { golpe, dano: n.luta.ataque * golpe.poder, acerto: g.n }, d.resultado).eventos);
    }
  }

  /**
   * Fase 27 (ARTE): os eventos do Combate 2.0 tocam os clipes nos corpos (golpes do combo, aparo perfeito, guarda,
   * esquiva perfeita, atordoado e as ações dos papéis do bando). Chamado uma vez, pelo sistema combate2. O dano do
   * combo já cai no `golpeAtivo` da regra, que é o mesmo instante do evento `impacto` do clipe (docs/planos/fase-27.md).
   */
  ligarCorposC2(this: Game): void {
    if (this.c2.desligarCorpos) return;
    this.c2.desligarCorpos = ligarClipesDeCombate2((ref) => (ref.lado === 'heroi' ? this.heroes[ref.id]?.model : this.combat.modelOf(ref.id)));
  }

  desligarCorposC2(this: Game): void {
    this.c2.desligarCorpos?.();
    this.c2.desligarCorpos = null;
  }

  /** Aparar: um brilho curto na frente do monstro e o clipe da postura de guarda (aparar não gera evento). */
  mostrarAparoC2(this: Game, h: Hero): void {
    const p = h.body;
    this.combat.effects.ring(p.x + Math.sin(p.facing) * 0.9, p.y + 0.9, p.z + Math.cos(p.facing) * 0.9, 0.9, 0xffd23a, 0.25);
    h.model.aparar();
    this.training?.onAction(h, 'esquivar');
  }

  /** Eventos do lutador: balanço do golpe, quadro ativo (o dano), aparo no vazio. Publica tudo para SOM e EFEITOS. */
  tratarEventosC2(this: Game, h: Hero, evs: readonly EventoCombate2[]): void {
    for (const e of evs) {
      if (e.tipo === 'golpe') this.comecarGolpeC2(h, e.corrente);
      else if (e.tipo === 'golpeAtivo') this.golpeAtivoC2(h, e.corrente);
      else if (e.tipo === 'aparoNoVazio' && h === this.p1) this.overlay.float('…', 'float-miss', h.body.x, h.body.y + 1.8, h.body.z, 0.5);
    }
    if (evs.length) emitirCombate2(evs);
  }

  /** O golpe começou: vira para o alvo mais perto, toca o balanço e mostra o cooldown na barra. */
  comecarGolpeC2(this: Game, h: Hero, corrente: string): void {
    const s = h.session;
    const p = passoDe(corrente);
    if (!s || !p) return;
    const range = INVESTIDA.range + baseMods(s.monster.base).reach;
    const near = this.lockTarget(h, range + 1) ?? this.combat.inCone(h.body.x, h.body.z, h.body.facing, range, Math.PI)[0];
    if (near) this.faceTo(h, near.x, near.z);
    s.cooldowns.investida = duracao(p) / 1000;
    // O clipe do golpe (combo.L, combo.LLP...) sai do evento 'golpe' (ligarCorposC2).
    this.audio.swing();
    this.c2.contagem.combos[corrente] = (this.c2.contagem.combos[corrente] ?? 0) + 1;
    if (p.fim && h === this.p1) this.overlay.float(p.nome, 'float-combo', h.body.x, h.body.y + 2.1, h.body.z, 0.7);
    this.training?.onAction(h, 'atacar');
  }

  /** O quadro ativo de um golpe do combo: dano em cone (o Rodopio bate em volta), postura, empurrão e derrubada. */
  golpeAtivoC2(this: Game, h: Hero, corrente: string): void {
    const s = h.session;
    const passoC = passoDe(corrente);
    if (!s || !passoC) return;
    const p = h.body;
    const range = INVESTIDA.range + baseMods(s.monster.base).reach + (passoC.fim ? 0.3 : 0);
    const arc = corrente === 'LLL' ? Math.PI : INVESTIDA.arc;
    // Fase 30: voando a mais de 3 m do chão, o corpo a corpo não alcança nada (a mesma regra da Investida).
    const alcanca = jogadorAlcancaAlvo(p.flight.estado, p.altitude);
    const targets = alcanca ? this.combat.inCone(p.x, p.z, p.facing, range, arc) : [];
    const stats = effectiveStats(s);
    const mods = h.mods;
    const l = this.lutadorDe(h);
    const contra = targets.length ? gastarContra(l) : 1;
    if (contra > 1) this.overlay.float(tr('jogo.combate2.golpeAtivoC2.contra_golpe'), 'float-crit', p.x, p.y + 2.2, p.z, 0.8);
    const base = meleePower(stats, s.monster.level) * (1 + (mods?.melee ?? 0)) * this.danoNoAr(h) * this.multDanoConteudo(h, 'corpo') * passoC.dano * contra;
    let critico = false;
    for (const w of targets) {
      const hit = rollHit(base, w.defense, this.bossAdapt(w, 'investida'), critChance(stats) + (mods?.crit ?? 0), this.hitRng);
      critico ||= hit.crit;
      this.c2.golpeAtual = { postura: passoC.postura, quebraGuarda: !!passoC.quebraGuarda, elemento: null, heroi: h.index };
      this.combat.hit(
        w,
        hit,
        { fromX: p.x, fromZ: p.z, knock: passoC.empurra ? 7 : passoC.derruba ? 4 : 2, effect: passoC.derruba ? 'atordoar' : undefined, power: hit.amount },
        h.index,
      );
      this.c2.golpeAtual = null;
      this.lifesteal(h, hit.amount);
      if (hasAffix(w, 'espinhoso')) this.thorns(h, hit.amount);
      this.trainStat(h, 'forca', TRAINING.meleeHit);
    }
    if (targets.length) {
      const ms = hitstopDe(passoC, critico);
      this.c2.hitstopAte = Math.max(this.c2.hitstopAte, this.c2.real + ms);
      emitirCombate2([{ tipo: 'hitstop', ms }]);
      return;
    }
    // Duelo (fase 13): sem selvagem no cone, o golpe vai no outro jogador.
    const foe = alcanca ? this.duelFoe(h, range + 0.8) : null;
    if (foe) {
      this.faceTo(h, foe.x, foe.z);
      const hit = rollHit(
        meleePower(stats, s.monster.level) * (1 + (mods?.melee ?? 0)) * passoC.dano,
        this.duelDefense(foe.index),
        1,
        critChance(stats) + (mods?.crit ?? 0),
        this.hitRng,
      );
      this.duelDamage(foe.index, hit.amount);
    }
  }

  /**
   * Um golpe inimigo chega no herói: aparar (só o aparável), guarda, esquiva perfeita ou esquiva comum.
   * Devolve o resultado e o fator do dano (0 aparado ou esquivado, 0,5 na guarda, 1 acertou).
   */
  defenderC2(this: Game, h: Hero, w: WildState | null, defesa: DefesaGolpe, acertaria = true): { resultado: ResultadoDefesa; danoMult: number } {
    const l = this.lutadorDe(h);
    const r = resolverImpacto(l, { defesa, acertaria, atacante: w ? selvagem(w.id) : null });
    const p = h.body;
    if (r.resultado === 'aparado') {
      this.c2.contagem.aparos++;
      this.overlay.float(tr('jogo.combate2.defenderC2.aparou'), 'float-crit', p.x, p.y + 1.9, p.z, 0.9);
      // O estouro do aparo é da fase 28 (EFEITOS escuta 'aparoPerfeito').
      this.c2.hitstopAte = Math.max(this.c2.hitstopAte, this.c2.real + 110);
      if (h === this.p1) this.count('aparos');
    } else if (r.resultado === 'guarda') {
      this.c2.contagem.guardas++;
      this.overlay.float(tr('jogo.combate2.defenderC2.guarda'), 'float-miss', p.x, p.y + 1.9, p.z, 0.7);
    } else if (r.resultado === 'esquivaPerfeita') {
      this.c2.contagem.esquivasPerfeitas++;
      this.overlay.float(tr('jogo.combate2.defenderC2.esquiva_perfeita'), 'float-good', p.x, p.y + 1.9, p.z, 1);
      if (h === this.p1) this.count('esquivasPerfeitas');
    }
    for (const e of r.eventos)
      if (e.tipo === 'cameraLenta') {
        this.c2.lentaAte = this.c2.real + e.ms;
        this.c2.lentaFator = e.fator;
      }
    emitirCombate2(r.eventos);
    return { resultado: r.resultado, danoMult: r.danoMult };
  }

  /** Quanto o mundo anda neste quadro: parado no hitstop, devagar na câmera lenta (o jogador anda no tempo real). */
  escalaDoMundoC2(this: Game): number {
    const c = this.c2;
    if (c.real < c.hitstopAte) return 0.04;
    if (c.real < c.lentaAte) return c.lentaFator;
    const l = c.lutadores.get(0);
    return l ? escalaTempo(l) : 1;
  }

  // ---------- Reações ----------

  /**
   * A reação (ou a combinação antiga por estado) de uma ativa num selvagem. Chamado no spellHit antes do acerto:
   * devolve o multiplicador da reação e a combinação antiga (só quando não houve reação).
   */
  reacaoNoGolpeC2(this: Game, h: Hero, spell: SpellDef, w: WildState, poder: number): { mult: number; combo: Combo | null } {
    const c = this.c2;
    // O chefe novo tem as reações dentro da luta (golpeNoChefe): aqui só se guarda o elemento do golpe.
    c.golpeAtual = { postura: POSTURA_ATIVA, quebraGuarda: false, elemento: spell.element ?? null, heroi: h.index };
    if (c.chefe?.wildId === w.id) return { mult: 1, combo: null };
    const r = reacaoOuCombo(c.marcas, w, spell.element ?? null, c.relogio);
    emitirCombate2(r.eventos);
    if (!r.reacao) return { mult: 1, combo: r.combo };
    const vizinhos = this.combat.inRadius(w.x, w.z, 6);
    const res = aplicarReacao(c.marcas, r.reacao, w, vizinhos, poder, c.relogio);
    const guardado = c.golpeAtual;
    c.golpeAtual = null;
    if (res.reacao.area) {
      for (const o of res.atingidos) {
        this.combat.hit(o, rollHit(poder * res.reacao.area.fracao, o.defense, 1, 0, this.hitRng), { fromX: w.x, fromZ: w.z }, h.index);
      }
    }
    c.golpeAtual = guardado;
    if (res.campo) c.campos.push(res.campo);
    if (res.curaAtacante > 0) this.heal(h, poder * res.mult * res.curaAtacante);
    const m = this.membroC2(w.id);
    if (res.postura > 0 && m?.postura)
      golpeNoEscudeiro(m, w, { x: w.x + Math.sin(w.facing), z: w.z + Math.cos(w.facing) }, { postura: res.postura }, c.relogio);
    const y = this.combat.alturaDoChao(w.x, w.z) + 2.4 * CREATURES[w.species].size;
    this.overlay.float(`${res.reacao.nome}!`, 'float-combo', w.x, y, w.z, 1.2);
    // A área da reação é desenhada pela fase 28 (EFEITOS escuta 'reacao', com x, z e raio).
    c.hitstopAte = Math.max(c.hitstopAte, c.real + 70);
    c.contagem.reacoes++;
    c.ultimaReacao = res.reacao.id;
    const s = h.session;
    if (s && registrarReacao(s.world, res.reacao.id))
      this.toast(tr('jogo.combate2.reacaoNoGolpeC2.reacao_descoberta', { nome: res.reacao.nome, texto: res.reacao.texto }), 'good', h);
    emitirCombate2([...res.eventos, { tipo: 'hitstop', ms: 70 }]);
    return { mult: res.mult, combo: null };
  }

  // ---------- Golpes nos selvagens ----------

  /** Gancho da cena antes de um golpe cair num selvagem: guarda do escudeiro e mecânicas do chefe novo. */
  antesDoGolpeC2(this: Game, w: WildState, hit: Hit, by: number): Hit | null {
    const c = this.c2;
    const g = c.golpeAtual;
    c.golpeAtual = null;
    c.golpeados.add(w.id);
    const y = this.combat.alturaDoChao(w.x, w.z) + 1.8 * sizeOf(w);
    const n = c.chefe;
    if (n && n.wildId === w.id) {
      n.ultimo = by;
      if (g?.final || n.luta.vencido) return { ...hit, amount: Math.max(1, w.hp) };
      if (!alvejavel(n.luta)) {
        this.overlay.float(
          n.luta.nevoa.ativa ? tr('jogo.combate2.antesDoGolpeC2.sumiu_nevoa') : tr('jogo.combate2.antesDoGolpeC2.imune'),
          'float-miss',
          w.x,
          y,
          w.z,
          0.7,
        );
        return null;
      }
      const r = golpeNoChefe(
        n.luta,
        c.marcas,
        { dano: hit.amount, elemento: g?.elemento ?? null, postura: g?.postura ?? 0, quebraGuarda: g?.quebraGuarda },
        this.hitRng,
      );
      this.eventosDoChefeNovo(r.eventos);
      if (r.reacao) {
        c.contagem.reacoes++;
        c.ultimaReacao = r.reacao.id;
        this.overlay.float(`${r.reacao.nome}!`, 'float-combo', w.x, y + 0.6, w.z, 1.2);
        const s = this.heroAt(by).session;
        if (s && registrarReacao(s.world, r.reacao.id))
          this.toast(tr('jogo.combate2.antesDoGolpeC2.reacao_descoberta', { nome: r.reacao.nome, texto: r.reacao.texto }), 'good');
      }
      if (r.reflexo) {
        this.overlay.float(tr('jogo.combate2.antesDoGolpeC2.reflexo'), 'float-miss', w.x, y, w.z, 0.8);
        return null;
      }
      if (r.dano <= 0) {
        this.overlay.float('0', 'float-miss', w.x, y, w.z, 0.6);
        return null;
      }
      return { ...hit, amount: Math.max(1, Math.round(r.dano)), mult: hit.mult * r.mult };
    }
    const m = this.membroC2(w.id);
    if (m?.postura) {
      const from = this.heroAt(by).body;
      const r = golpeNoEscudeiro(m, w, { x: from.x, z: from.z }, { postura: g?.postura ?? 4, quebraGuarda: g?.quebraGuarda }, c.relogio);
      if (r.quebrou) {
        this.overlay.float(tr('jogo.combate2.antesDoGolpeC2.guarda_quebrada'), 'float-crit', w.x, y + 0.5, w.z, 1);
        emitirCombate2([{ tipo: 'posturaQuebrada', alvo: selvagem(w.id), ms: 2200 }]);
        applyEffect(w, 'atordoar', 1);
      } else if (r.mult < 1) this.overlay.float(tr('jogo.combate2.antesDoGolpeC2.bloqueou'), 'float-miss', w.x, y + 0.5, w.z, 0.6);
      if (r.mult !== 1) return { ...hit, amount: Math.max(1, Math.round(hit.amount * r.mult)), mult: hit.mult * r.mult };
    }
    return hit;
  }

  /** Gancho da IA: o bando dá o destino e o token; o chefe novo não morde e para durante o golpe. */
  contextoDaIaC2(this: Game, w: WildState, base: WildContext): WildContext | null {
    const n = this.c2.chefe;
    if (n && n.wildId === w.id) {
      w.angry = 30;
      if (w.mode === 'vagar' || w.mode === 'voltar') w.mode = 'perseguir';
      const l = n.luta;
      const parado = !!l.golpe || exposto(l) || l.tempo < l.rugeAte || l.voo.noAr || l.tempo < l.recuperaAte;
      return { ...base, semMordida: true, destino: parado ? { x: w.x, z: w.z } : undefined, aggroMult: 4 };
    }
    const m = this.membroC2(w.id);
    return m ? ctxDoMembro(m, base) : base;
  }

  membroC2(this: Game, id: number): Membro | null {
    const b = this.c2.bandos.get(this.c2.bandoDe.get(id) ?? -1);
    return b?.membros.find((m) => m.id === id) ?? null;
  }

  // ---------- Bandos ----------

  /** Um selvagem agressivo nasceu sozinho: às vezes ele vem com o bando (papéis pelo nível). */
  aoNascerC2(this: Game, w: WildState): void {
    const def = CREATURES[w.species];
    if (def.temperament !== 'agressivo' || w.elite || this.hitRng() >= CHANCE_BANDO) return;
    const papeis = composicaoPorNivel(w.level, this.hitRng);
    const vivos = this.combat.wilds.filter((o) => o.mode !== 'morto').length;
    const extra = Math.min(papeis.length - 1, MAX_WILDS + 2 - vivos);
    if (extra < 1) return;
    const grupo = [w];
    for (let i = 0; i < extra; i++) {
      const a = (i / extra) * Math.PI * 2 + this.hitRng();
      const x = w.x + Math.cos(a) * 2.6;
      const z = w.z + Math.sin(a) * 2.6;
      if (this.combat.alturaDoChao(x, z) < this.world.waterLevel + 0.1) continue;
      grupo.push(this.combat.spawn(w.species, w.level, x, z));
    }
    if (grupo.length > 1) this.formarBandoC2(grupo, papeis);
  }

  /** Forma um bando com selvagens já criados: vida em grupo, papéis e o ícone de cada papel no nome. */
  formarBandoC2(this: Game, ws: WildState[], papeis: readonly PapelId[]): Bando {
    const c = this.c2;
    const b = criarBando(c.proximoBando++, ws, papeis, JANELAS[this.settings.access.assist ? 'assistido' : 'normal'].tokens);
    c.bandos.set(b.id, b);
    for (const m of b.membros) {
      c.bandoDe.set(m.id, b.id);
      const p = PAPEIS[m.papel];
      if (p.icone) this.combat.markRole(m.id, p.icone, `${p.nome}: ${p.dica}`);
    }
    return b;
  }

  /**
   * Avisos para o som e os efeitos: o bote de um selvagem comum (aparável) e as marcas de um guardião antigo
   * (só a esquiva salva). Os do bando e os dos chefes novos saem das regras deles.
   */
  avisoDoSelvagemC2(this: Game, w: WildState): void {
    emitirCombate2([{ tipo: 'aviso', origem: selvagem(w.id), golpe: 'mordida', ms: Math.round(w.windup * 1000), defesa: 'aparavel' }]);
  }

  avisoDoGuardiaoC2(this: Game, w: WildState, marcas: readonly Telegraph[]): void {
    emitirCombate2(
      marcas.map((t) => ({ tipo: 'aviso' as const, origem: selvagem(w.id), golpe: t.attack, ms: Math.round(t.total * 1000), defesa: 'esquivavel' as const })),
    );
  }

  /** Um passo de todos os bandos: papéis, tiros (aparáveis: voltam para o atirador) e bandos desfeitos. */
  passoBandosC2(this: Game, dtMs: number): void {
    const c = this.c2;
    if (!c.bandos.size) return;
    const por = new Map(this.combat.wilds.map((w) => [w.id, w] as const));
    const alvo = this.players.find((o) => this.standing(o)) ?? this.p1;
    for (const b of [...c.bandos.values()]) {
      if (!b.membros.some((m) => por.has(m.id))) {
        c.bandos.delete(b.id);
        for (const m of b.membros) c.bandoDe.delete(m.id);
        continue;
      }
      const r = passoBando(b, por, { px: alvo.body.x, pz: alvo.body.z, dtMs, rng: this.hitRng, golpeados: c.golpeados });
      emitirCombate2(r.eventos);
      for (const e of r.eventos) {
        if (e.tipo !== 'papel' || e.ator.lado !== 'selvagem') continue;
        const w = por.get(e.ator.id);
        if (!w) continue;
        const y = this.combat.alturaDoChao(w.x, w.z) + 2 * sizeOf(w);
        if (e.acao === 'cura') this.overlay.float(tr('jogo.combate2.passoBandosC2.cura'), 'float-heal', w.x, y, w.z, 0.8);
        else if (e.acao === 'curaInterrompida') this.overlay.float(tr('jogo.combate2.passoBandosC2.cura_interrompida'), 'float-miss', w.x, y, w.z, 0.8);
        else if (e.acao === 'ordem') this.overlay.float(tr('jogo.combate2.passoBandosC2.ao_ataque'), 'float-bad', w.x, y, w.z, 0.9);
        else if (e.acao === 'moralQuebrada') this.overlay.float(tr('jogo.combate2.passoBandosC2.fogem'), 'float-good', w.x, y, w.z, 0.9);
      }
      for (const imp of r.impactos) {
        const de = por.get(imp.de);
        const h = this.players.find((o) => this.standing(o) && Math.hypot(o.body.x - imp.x, o.body.z - imp.z) < 1.6);
        this.combat.effects.burst(imp.x, this.combat.alturaDoChao(imp.x, imp.z) + 0.8, imp.z, 0xffb347, 0.6);
        if (!h || !de) continue;
        this.onBite(h, de, imp.dano, {
          deLonge: true,
          aoAparar: () => {
            c.contagem.disparosAparados++;
            if (de.mode === 'morto') return;
            this.combat.hit(de, rollHit(danoDevolvido(imp), de.defense * 0.5, 1, 0, this.hitRng), { fromX: h.body.x, fromZ: h.body.z, knock: 3 }, h.index);
            this.overlay.float(tr('jogo.combate2.passoBandosC2.devolvido'), 'float-crit', de.x, this.combat.alturaDoChao(de.x, de.z) + 2, de.z, 0.9);
          },
        });
      }
    }
    c.golpeados.clear();
  }

  /** Fenda e ajudantes dos guardiões: o grupo vira bando (vida em grupo e papéis pelo nível). */
  bandoDeOndaC2(this: Game, ws: WildState[]): void {
    if (ws.length < 2) {
      for (const w of ws) w.angry = Math.max(w.angry, 30);
      return;
    }
    const papeis = composicaoPorNivel(ws[0].level, this.hitRng);
    this.formarBandoC2(
      ws,
      ws.map((_, i) => papeis[i] ?? 'comum'),
    );
  }

  // ---------- Chefes novos ----------

  /** Pode acordar este chefe agora? (nível mínimo; a caixa de areia libera tudo). Devolve o porquê, ou null. */
  bloqueioDoChefeNovo(this: Game, id: ChefeId): string | null {
    const s = this.p1.session;
    if (!s) return tr('jogo.combate2.bloqueioDoChefeNovo.sem_jogo');
    if (this.sandbox) return null;
    const def = CHEFES[id];
    return s.monster.level < def.minNivel ? tr('jogo.combate2.bloqueioDoChefeNovo.dorme_aqui_volte_nivel', { nome: def.nome, minNivel: def.minNivel }) : null;
  }

  /**
   * Acorda um chefe novo em (x, z). As arenas do mundo acordam sozinhas (sistema `combate2`); as das masmorras
   * chamam `acordarChefeDaMasmorra` na sala final. Devolve false se já há uma luta.
   */
  acordarChefeNovo(this: Game, id: ChefeId, x: number, z: number): boolean {
    const s = this.p1.session;
    if (!s || this.c2.chefe || this.fight || this.rift) return false;
    const def = CHEFES[id];
    const wins = s.world.chefes[id] ?? 0;
    const nivel = def.nivel + 2 * Math.min(5, wins);
    for (const o of this.combat.wilds) if (Math.hypot(o.x - x, o.z - z) < def.arena + 6) this.combat.despawn(o.id);
    const w = this.combat.spawn(id as CreatureId, nivel, x, z - Math.min(6, def.arena * 0.4));
    const luta = iniciarLuta(id, { ref: selvagem(w.id), nivel, assistido: this.settings.access.assist });
    const mult = coopBossMult(this.players.length);
    luta.vidaMax = Math.round(luta.vidaMax * mult);
    luta.vida = luta.vidaMax;
    w.maxHp = luta.vidaMax;
    w.hp = w.maxHp;
    w.defense = luta.defesa;
    w.attack = luta.ataque;
    w.homeX = x;
    w.homeZ = z;
    w.mode = 'perseguir';
    w.angry = 30;
    const cena = new CenaChefeNovo(new THREE.Color(ELEMENTS[def.elemento].color).getHex(), def.arena, 1.6 * CREATURES[id as CreatureId].size);
    this.combat.group.add(cena.group);
    this.c2.chefe = { luta, wildId: w.id, cx: x, cz: z, marca: null, avisoMs: 1, cena, reflexos: [], ultimo: 0 };
    // Fase 30 (VOO): sem voar durante a luta do chefe novo (a regra é do VOO; o fim da luta solta).
    this.bloqueiosDeVoo.add('chefe');
    this.audio.setBattle(def.musica, 0);
    this.toast(`☠ ${def.intro}`, 'bad');
    this.toast(tr('jogo.combate2.acordarChefeNovo.nv', { nome: def.nome, toLowerCase: def.titulo.toLowerCase(), nivel }), 'warn');
    if (this.settings.access.assist) this.toast(tr('jogo.combate2.acordarChefeNovo.dica', { valor: def.dicas[0] }), 'info');
    return true;
  }

  /** Para o MAPA: a sala final de uma masmorra com arena (forno e observatório) acorda o chefe dela. */
  acordarChefeDaMasmorra(this: Game, masmorra: MasmorraId, x: number, z: number): boolean {
    const id = CHEFE_IDS.find((c) => {
      const l = CHEFES[c].local;
      return l.tipo === 'masmorra' && l.masmorra === masmorra;
    });
    if (!id || this.bloqueioDoChefeNovo(id)) return false;
    return this.acordarChefeNovo(id, x, z);
  }

  /**
   * O prêmio de combate no baú de cada masmorra (gancho do MAPA em `recompensaDaMasmorra`): uma runa de nível 2
   * da família da masmorra, para o equipamento de quem chega à sala final.
   */
  premioDeCombateDaMasmorra(this: Game, id: MasmorraId): ReadonlyArray<{ item: ItemId; qtd: number }> {
    return [{ item: runeId(RUNA_DA_MASMORRA[id], 2), qtd: 1 }];
  }

  /**
   * As arenas reservadas pelo MAPA: as do mundo (pântano e planalto) e as salas finais das masmorras (Forno Antigo
   * e Observatório, em coordenadas do espaço). Entrar acorda o chefe, se ele ainda não foi vencido.
   */
  vigiarArenasC2(this: Game): void {
    const s = this.p1.session;
    if (!s || this.c2.chefe || this.fight || this.rift || this.mode !== 'playing') return;
    const p = this.p1.body;
    const espaco = this.mapa31?.espaco ?? null;
    const masmorra = espaco?.masmorra?.id ?? null;
    for (const id of CHEFE_IDS) {
      const def = CHEFES[id];
      if ((s.world.chefes[id] ?? 0) > 0) continue;
      const aqui = def.local.tipo === 'bioma' ? !espaco : def.local.masmorra === masmorra;
      if (!aqui) continue;
      const d = Math.hypot(p.x - def.posicao.x, p.z - def.posicao.z);
      if (d > def.arena + 12) this.c2.avisados.delete(id);
      if (d > def.arena * 0.7) continue;
      const block = this.bloqueioDoChefeNovo(id);
      if (block) {
        if (!this.c2.avisados.has(id)) {
          this.c2.avisados.add(id);
          this.toast(block, 'info');
        }
        continue;
      }
      this.acordarChefeNovo(id, def.posicao.x, def.posicao.z);
      return;
    }
  }

  /** Eventos da luta do chefe novo: avisos na tela, música da fase e o rugido. */
  eventosDoChefeNovo(this: Game, evs: readonly EventoCombate2[]): void {
    const n = this.c2.chefe;
    if (!n) return;
    const def = n.luta.def;
    const w = this.combat.find(n.wildId);
    for (const e of evs) {
      if (e.tipo === 'posturaQuebrada') this.toast(tr('jogo.combate2.eventosDoChefeNovo.perdeu_postura_bata_agora', { nome: def.nome }), 'good');
      if (e.tipo !== 'chefe') continue;
      if (e.acao === 'fase' && e.fase !== undefined) {
        this.toast(tr('jogo.combate2.eventosDoChefeNovo.fase', { nome: def.nome, valor: e.fase + 1, nome2: def.fases[e.fase].nome }), 'warn');
        this.audio.setBattle(def.musica, e.fase);
        this.audio.growl();
        if (w) this.overlay.float(tr('jogo.combate2.eventosDoChefeNovo.rugido'), 'float-crit', w.x, this.combat.alturaDoChao(w.x, w.z) + 4, w.z, 1.4);
      } else if (e.acao === 'escondeu') this.toast(tr('jogo.combate2.eventosDoChefeNovo.sumiu_nevoa_bote_so', { nome: def.nome }), 'warn');
      else if (e.acao === 'revelou' && w)
        this.overlay.float(tr('jogo.combate2.eventosDoChefeNovo.revelada'), 'float-good', w.x, this.combat.alturaDoChao(w.x, w.z) + 3, w.z, 1);
      else if (e.acao === 'voou') this.toast(tr('jogo.combate2.eventosDoChefeNovo.levantou_voo_esquive_mergulho', { nome: def.nome }), 'warn');
      else if (e.acao === 'cravou') this.toast(tr('jogo.combate2.eventosDoChefeNovo.cravou_chao', { nome: def.nome }), 'good');
      else if (e.acao === 'escudo') this.toast(tr('jogo.combate2.eventosDoChefeNovo.escudo_luz_so_reacao'), 'warn');
      else if (e.acao === 'escudoQuebrado') this.toast(tr('jogo.combate2.eventosDoChefeNovo.escudo_quebrou'), 'good');
      else if (e.acao === 'espelhos') this.toast(tr('jogo.combate2.eventosDoChefeNovo.reflexos_aparar_reacoes_quebram'), 'warn');
      else if (e.acao === 'guardaQuebrada') this.toast(tr('jogo.combate2.eventosDoChefeNovo.guarda_quebrada'), 'good');
    }
    emitirCombate2(evs);
  }

  /** Um passo da luta do chefe novo (tempo do mundo): regras, marcas no chão, impactos, reflexos e névoa. */
  passoChefeNovo(this: Game, dtMs: number): void {
    const n = this.c2.chefe;
    if (!n) return;
    const w = this.combat.find(n.wildId);
    const def = n.luta.def;
    if (!w) {
      this.encerrarChefeNovo(false);
      return;
    }
    if (this.players.every((o) => Math.hypot(o.body.x - n.cx, o.body.z - n.cz) > def.arena + 16)) {
      this.encerrarChefeNovo(false);
      this.toast(tr('jogo.combate2.passoChefeNovo.voce_saiu_arena_volta', { nome: def.nome }), 'warn');
      return;
    }
    const l = n.luta;
    if (w.mode !== 'morto' && !l.vencido) {
      // Queimadura e veneno (do stepWild) contam na vida da luta.
      if (w.hp < l.vida) l.vida = w.hp;
      const up = this.players.filter((o) => this.standing(o));
      const aim = up.sort((a, b) => Math.hypot(a.body.x - w.x, a.body.z - w.z) - Math.hypot(b.body.x - w.x, b.body.z - w.z))[0] ?? this.p1;
      const antes = l.golpe;
      const r = passoChefe(l, dtMs, this.hitRng, this.c2.marcas);
      this.eventosDoChefeNovo(r.eventos);
      if (l.golpe && l.golpe !== antes) {
        const g = golpeDe(l, l.golpe.id);
        n.marca = marcaDoGolpe(g, w, aim.body);
        n.avisoMs = Math.max(1, l.golpe.falta);
        this.faceToWildC2(w, aim.body.x, aim.body.z);
        this.audio.growl();
      }
      for (const imp of r.impactos) this.impactoDoChefeNovo(n, w, imp);
      if (!l.golpe) n.marca = null;
      if (l.vida < w.hp) w.hp = Math.max(0, l.vida);
      if (l.vencido) {
        this.c2.golpeAtual = { postura: 0, quebraGuarda: false, elemento: null, heroi: n.ultimo, final: true };
        this.combat.hit(w, { amount: Math.max(1, w.hp), crit: false, mult: 1 }, {}, n.ultimo);
        this.c2.golpeAtual = null;
        return;
      }
    }
    this.verChefeNovo(n, w);
  }

  faceToWildC2(this: Game, w: WildState, x: number, z: number): void {
    w.facing = Math.atan2(x - w.x, z - w.z);
  }

  /** Um acerto de golpe do chefe novo: quem está na marca se defende (aparar, esquivar) e a luta responde. */
  impactoDoChefeNovo(this: Game, n: LutaNova, w: WildState, imp: Parameters<typeof responderImpacto>[1]): void {
    const m = n.marca ?? marcaDoGolpe(imp.golpe, w, this.p1.body);
    const y = this.combat.alturaDoChao(m.x, m.z);
    this.combat.effects.ring(m.x, y + 0.2, m.z, m.forma === 'linha' ? 1.6 : m.alcance, 0xffffff, 0.35);
    for (const h of this.players) {
      if (!this.standing(h) || !dentroDaMarca(m, h.body.x, h.body.z)) continue;
      const d = this.defenderC2(h, w, imp.golpe.defesa);
      const resp = responderImpacto(n.luta, imp, d.resultado);
      this.eventosDoChefeNovo(resp.eventos);
      if (resp.refletido > 0) {
        this.overlay.float(
          tr('jogo.combate2.impactoDoChefeNovo.devolvido', { n: Math.round(resp.refletido) }),
          'float-crit',
          w.x,
          this.combat.alturaDoChao(w.x, w.z) + 3,
          w.z,
          1,
        );
        w.hp = Math.max(1, Math.min(w.hp, n.luta.vida));
      }
      if (d.danoMult > 0) this.onBite(h, w, imp.dano * d.danoMult, { resolvido: true });
    }
  }

  /** Névoa, voo, escudo, reflexos e a marca no chão a cada quadro. */
  verChefeNovo(this: Game, n: LutaNova, w: WildState): void {
    const l = n.luta;
    const model = this.combat.modelOf(w.id);
    const gy = this.combat.alturaDoChao(w.x, w.z);
    const alto = l.voo.noAr ? 6 : 0;
    if (model) {
      model.root.position.y = gy + alto;
      model.root.visible = !l.nevoa.ativa || this.time % 0.9 < 0.08;
    }
    n.cena.atualizar({
      cx: n.cx,
      cz: n.cz,
      y: this.combat.alturaDoChao(n.cx, n.cz),
      chefe: { x: w.x, y: gy + alto + 1.2 * CREATURES[w.species].size, z: w.z },
      nevoa: l.nevoa.ativa,
      escudo: l.escudo.ativo,
      ms: l.tempo,
    });
    const g = l.golpe ? golpeDe(l, l.golpe.id) : null;
    n.cena.marcar(n.marca, g?.defesa ?? 'area', this.combat.alturaDoChao(n.marca?.x ?? w.x, n.marca?.z ?? w.z), l.golpe ? 1 - l.golpe.falta / n.avisoMs : 0);
    // Reflexos da Lumiara: cópias translúcidas em volta, girando.
    const quer = l.espelhos.copias;
    while (n.reflexos.length < quer && model?.currentGenome) {
      const copia = new SculptCreature(model.currentGenome, { role: 'boss' });
      copia.usarRostoProprio(() => {
        const r = model.rostoMontado?.clone(true);
        return r ?? new THREE.Group();
      });
      copia.root.scale.copy(model.root.scale);
      copia.root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          mat.transparent = true;
          mat.opacity = 0.42;
          mat.depthWrite = false;
        }
      });
      this.combat.group.add(copia.root);
      n.reflexos.push(copia);
    }
    while (n.reflexos.length > quer) {
      const r = n.reflexos.pop()!;
      this.combat.effects.burst(r.root.position.x, r.root.position.y + 1.5, r.root.position.z, 0xfff6d0, 1);
      r.root.removeFromParent();
      r.dispose();
    }
    if (n.reflexos.length) {
      const pos = this.reflexosC2(n, w);
      n.reflexos.forEach((r, i) => {
        const p = pos[i + 1];
        r.root.position.set(p.x, this.combat.alturaDoChao(p.x, p.z), p.z);
        r.root.rotation.y = w.facing;
        r.animate(0.016, { speedNorm: 0, grounded: true, swimming: false, landed: false, far: false, look: null, mood: 'bravo' });
      });
    }
  }

  reflexosC2(this: Game, n: LutaNova, w: WildState): Array<{ x: number; z: number }> {
    const k = n.reflexos.length;
    return Array.from({ length: k + 1 }, (_, i) => {
      const a = (i / (k + 1)) * Math.PI * 2 + n.luta.tempo * 0.0004;
      return { x: w.x + Math.sin(a) * 4, z: w.z + Math.cos(a) * 4 };
    });
  }

  /** Fase 28 (EFEITOS): onde estão os espelhos vivos do chefe (a Lumiara), para o motor desenhar neles. */
  reflexosDoChefeC2(this: Game, id: ChefeId): ReadonlyArray<{ x: number; z: number }> {
    const n = this.c2.chefe;
    if (!n || n.luta.id !== id) return [];
    return n.reflexos.map((r) => ({ x: r.root.position.x, z: r.root.position.z }));
  }

  /** A barra do topo para o chefe novo (no lugar da dos guardiões). Devolve false sem luta. */
  barraDoChefeNovo(this: Game, dt: number): boolean {
    const n = this.c2.chefe;
    const w = n ? this.combat.find(n.wildId) : null;
    if (!n || !w || this.mode === 'title' || this.mode === 'creating') return false;
    const def = n.luta.def;
    this.bossBar.show(
      {
        name: def.nome,
        title: def.titulo,
        level: w.level,
        hp: w.hp,
        maxHp: w.maxHp,
        marks: def.fases.slice(1).map((f) => f.em),
        phase: n.luta.fase,
        phaseName: def.fases[n.luta.fase].nome,
        immune: !alvejavel(n.luta),
      },
      dt,
    );
    return true;
  }

  /** O chefe novo caiu: recompensa (completa na primeira vez), diário, música e salvamento. Devolve false se não era ele. */
  chefeNovoDerrotado(this: Game, h: Hero, w: WildState): boolean {
    const n = this.c2.chefe;
    if (!n || n.wildId !== w.id) return false;
    const s = h.requireSession();
    const id = n.luta.id;
    const def = CHEFES[id];
    const primeira = registrarVitoria(s.world, id);
    const c = def.criatura;
    const xp = Math.round(c.xp * (1 + (w.level - 1) * 0.3) * (primeira ? 1 : 0.6));
    const brilhos = Math.round(((c.brilhos[0] + c.brilhos[1]) / 2) * (1 + (w.level - 1) * 0.25) * (primeira ? 1 : 0.7));
    s.wallet += brilhos;
    const got = [`+${xp} XP`, `+${brilhos} ✦`];
    const m = s.monster;
    if (primeira && def.recompensa.skillPoints) {
      m.skills.bonus += def.recompensa.skillPoints;
      got.push(tr('jogo.combate2.chefeNovoDerrotado.pontos_habilidade', { skillPoints: def.recompensa.skillPoints }));
    }
    const have = m.essences[def.elemento] ?? 0;
    const ess = Math.min(9, have + (primeira ? def.recompensa.essences : 1)) - have;
    if (ess > 0) {
      m.essences[def.elemento] = have + ess;
      got.push(tr('jogo.combate2.chefeNovoDerrotado.essencia', { n: ess, nome: ELEMENTS[def.elemento].name }));
    }
    const it = rollGear(def.recompensa.gear, w.level, primeira || this.hitRng() < 0.35 ? 'lendario' : 'epico', s.gear.nextUid++, this.hitRng, def.elemento);
    s.gear.bag.push(it);
    got.push(`${gearName(it)} (${RARITIES[it.rarity].name})${s.gear.bag.length > GEAR_BAG ? tr('jogo.combate2.chefeNovoDerrotado.mochila_acima_limite') : ''}`);
    this.questEvents({ type: 'boss', boss: id }, h);
    this.encerrarChefeNovo(true);
    this.audio.defeat();
    h.model.celebrate();
    this.grantXp(h, xp);
    this.toast(
      tr('jogo.combate2.chefeNovoDerrotado.vitoria_sobre', {
        who: this.who(h),
        nome: def.nome,
        valor: primeira ? '' : tr('jogo.combate2.chefeNovoDerrotado.novo'),
        lista: got.join(', '),
      }),
      'good',
      null,
      true,
    );
    this.overlay.float(`+${xp} XP`, 'float-good', w.x, this.combat.alturaDoChao(w.x, w.z) + 3, w.z, 1.6);
    this.saveNow();
    return true;
  }

  /** Fim da luta do chefe novo (vitória, saída da arena ou volta ao título). Sem vitória, uma dica aparece. */
  encerrarChefeNovo(this: Game, venceu: boolean, dica = true): void {
    const n = this.c2.chefe;
    if (!n) return;
    this.c2.chefe = null;
    this.bloqueiosDeVoo.delete('chefe');
    if (!venceu) {
      this.combat.despawn(n.wildId);
      const dicas = n.luta.def.dicas;
      if (dica && dicas.length && this.mode !== 'title')
        this.toast(tr('jogo.combate2.encerrarChefeNovo.dica', { valor: dicas[Math.floor(this.hitRng() * dicas.length)] }), 'info');
    }
    for (const r of n.reflexos) {
      r.root.removeFromParent();
      r.dispose();
    }
    n.cena.descartarCena();
    this.audio.setBattle(null);
    this.bossBar.show(null);
  }

  /** Limpa o combate ao sair do mundo ou trocar de save (marcas, bandos, campos, chefe). */
  limparC2(this: Game): void {
    this.encerrarChefeNovo(false, false);
    const c = this.c2;
    c.lutadores.clear();
    c.marcas.clear();
    c.campos.length = 0;
    c.bandos.clear();
    c.bandoDe.clear();
    c.golpeados.clear();
    c.golpeAtual = null;
    c.hitstopAte = c.lentaAte = 0;
  }

  /** Um passo das partes do mundo do Combate 2.0: campos no chão e marcas vencidas. */
  passoCamposC2(this: Game): void {
    const c = this.c2;
    if (c.campos.length) passoCampos(c.campos, this.combat.wilds, c.relogio);
  }

  /** Os guardiões antigos: os ajudantes que eles chamam também formam bando. */
  ajudantesDoGuardiaoC2(this: Game, ws: WildState[]): void {
    this.bandoDeOndaC2(ws);
  }

  /** Nome do guardião ou do chefe novo (depurador). */
  nomeDoChefeC2(this: Game): string | null {
    const n = this.c2.chefe;
    if (n) return n.luta.def.nome;
    return this.fight ? BOSSES[this.fight.boss].name : null;
  }
}

/** Para o depurador: os papéis de um bando. */
export const papeisDoBando = (b: Bando): PapelId[] => b.membros.map((m) => m.papel);
