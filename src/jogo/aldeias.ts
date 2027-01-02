import { wrapAngle } from '../core/math';
import { nextRiftTier, RIFT, riftUnlocked } from '../systems/endgame';
import { ITEMS } from '../data/items';
import {
  CHIEF_GREETING,
  GUIDE_GIFT,
  GUIDE_INTRO,
  GUIDE_TIPS,
  MERCHANT_GREETING,
  NPCS,
  FORGE,
  SMITH_GREETING,
  SMITH_TIPS,
  isVillager,
  type NpcId,
  type VillagerId,
} from '../data/npcs';
import { addItem } from '../systems/inventory';
import { bushReady, harvestBush, takeGuideGift, type Session, mineVein, veinReady } from '../systems/session';
import { type DialogOption } from '../ui/dialogBox';
import { WILD_SPECIES, WILD_IDS } from '../data/wild';
import { BOSS_IDS } from '../data/bosses';
import { inRing } from '../systems/coop';
import { dayOf, GROUNDS, runSeed, runsToday } from '../systems/training';
import { VEIN_REACH } from '../world/veins';
import { type Prop } from '../world/props';
import { Hero } from '../hero';
import { BOARD, BOSS_ARENAS, REP_MAX, repRank, TOTEM_REACH, TOTEMS, VILLAGE_IDS, VILLAGES, type VillageId } from '../data/places';
import type { QuestGiver } from '../data/quests';
import { deliverableTo, offersFrom, questDef } from '../systems/quests';
import { addToSet } from '../systems/profile';
import {
  BOARD_OF,
  BOARD_SPOT,
  BUILD_INFO,
  BUILD_SPOT,
  routineAt,
  VILLAGE_BUILDS,
  VILLAGE_OF_BOARD,
  VILLAGER_HOME,
  VILLAGER_LINES,
  type VillageBoardId,
} from '../data/villageLife';
import { buildVillageUpgrade } from '../render/worldModels';
import { hourOf } from '../systems/worldtime';
import { NPC_REACH, BUSH_REACH, type Interactable } from './comum';
import type { Game } from '../game';

import { t as tr, fmtLista } from '../i18n';
/** Aldeias e moradores: interação, conversas, rotina dos moradores, melhorias e defesa. Parte da classe Game: os métodos rodam com `this` = o jogo (veja docs/planos/fase-35.md). */
export class AldeiasPart {
  findInteractable(this: Game, h: Hero): Interactable | null {
    const s = h.session;
    if (!s) return null;
    // Fase 31: dentro de uma masmorra, casa ou Toca só valem as peças de lá.
    if (this.dentroDeEspaco()) return this.interagivelDoMapa31(h);
    const p = h.body;
    let best: Interactable | null = null;
    let bestD = Infinity;
    for (const npc of Object.values(NPCS)) {
      const at = this.npcSpot.get(npc.id) ?? npc;
      const d = Math.hypot(at.x - p.x, at.z - p.z);
      if (d < NPC_REACH && d < bestD) {
        best = { kind: 'npc', id: npc.id };
        bestD = d;
      }
    }
    // Village boards compete with walking villagers: the closest one wins.
    for (const v of VILLAGE_IDS) {
      const d = Math.hypot(BOARD_SPOT[v].x - p.x, BOARD_SPOT[v].z - p.z);
      if (d < NPC_REACH && d < bestD) {
        best = { kind: 'vboard', id: BOARD_OF[v] };
        bestD = d;
      }
    }
    // Fase 36: fogueira, caldeirão e forno (o mais perto ganha dos moradores que passam).
    const est = h === this.p1 ? this.estacaoInteragivel() : null;
    if (est && est.d < bestD) return { kind: 'estacao', id: est.estacao };
    if (best) return best;
    const porta = this.interagivelDoMapa31(h);
    if (porta) return porta;
    if (Math.hypot(FORGE.x - p.x, FORGE.z - p.z) < NPC_REACH) return { kind: 'forge', id: 'forja' };
    if (Math.hypot(BOARD.x - p.x, BOARD.z - p.z) < NPC_REACH) return { kind: 'board', id: 'quadro' };
    for (const id of s.world.totems) if (Math.hypot(TOTEMS[id].x - p.x, TOTEMS[id].z - p.z) < TOTEM_REACH) return { kind: 'totem', id };
    if (!this.duel && this.players.length > 1 && inRing(p.x, p.z)) return { kind: 'duelo', id: 'ringue' };
    if (h === this.p1 && !this.rift && !this.fight && !this.sandbox && riftUnlocked(s) && Math.hypot(RIFT.x - p.x, RIFT.z - p.z) < RIFT.reach)
      return { kind: 'fenda', id: 'fenda' };
    // Fase 36: um selvagem ferido, com fome ou com sede aceita ajuda.
    const nec = h === this.p1 ? this.selvagemNecessitado() : null;
    if (nec) return { kind: 'selvagem', id: nec.w.id };
    if (!this.fight)
      for (const id of BOSS_IDS)
        if ((s.world.bossWins[id] ?? 0) > 0 && Math.hypot(BOSS_ARENAS[id].x - p.x, BOSS_ARENAS[id].z - p.z) < NPC_REACH + 1.5) return { kind: 'altar', id };
    const ground = this.training?.nearGround(p.x, p.z);
    if (ground) return { kind: 'ground', id: ground };
    for (const v of [...this.veins, ...this.streamer.veins(), ...this.veiosDoMapa31()]) {
      const d = Math.hypot(v.x - p.x, v.z - p.z);
      if (d < VEIN_REACH && d < bestD && veinReady(s, v.id)) {
        best = { kind: 'vein', vein: v };
        bestD = d;
      }
    }
    if (best) return best;
    for (const b of [...this.bushes, ...this.streamer.bushes()]) {
      const d = Math.hypot(b.x - p.x, b.z - p.z);
      if (d < BUSH_REACH && d < bestD && bushReady(s, b.id)) {
        best = { kind: 'bush', bush: b };
        bestD = d;
      }
    }
    return best;
  }

  interactLabel(this: Game, t: Interactable): { desktop: string; touch: string } {
    if (t.kind === 'npc') return { desktop: tr('jogo.aldeias.interactLabel.falar', { nome: NPCS[t.id].name }), touch: tr('jogo.aldeias.interactLabel.falar2') };
    if (t.kind === 'forge') return { desktop: tr('jogo.aldeias.interactLabel.usar_forja'), touch: tr('jogo.aldeias.interactLabel.forja') };
    if (t.kind === 'board') return { desktop: tr('jogo.aldeias.interactLabel.quadro_avisos'), touch: tr('jogo.aldeias.interactLabel.quadro') };
    if (t.kind === 'vboard')
      return {
        desktop: tr('jogo.aldeias.interactLabel.pedidos', { nome: VILLAGES[VILLAGE_OF_BOARD[t.id]].name }),
        touch: tr('jogo.aldeias.interactLabel.pedidos2'),
      };
    if (t.kind === 'totem') return { desktop: tr('jogo.aldeias.interactLabel.totem_viagem_rapida'), touch: tr('jogo.aldeias.interactLabel.viajar') };
    if (t.kind === 'altar')
      return { desktop: tr('jogo.aldeias.interactLabel.altar', { nome: BOSS_ARENAS[t.id].name }), touch: tr('jogo.aldeias.interactLabel.altar2') };
    if (t.kind === 'duelo') return { desktop: tr('jogo.aldeias.interactLabel.comecar_duelo'), touch: tr('jogo.aldeias.interactLabel.duelo') };
    if (t.kind === 'fenda')
      return {
        desktop: tr('jogo.aldeias.interactLabel.fenda_desafios', { nextRiftTier: nextRiftTier(this.p1.requireSession()) }),
        touch: tr('jogo.aldeias.interactLabel.fenda'),
      };
    if (t.kind === 'estacao' || t.kind === 'selvagem') return this.rotuloConteudo(t);
    if (t.kind === 'vein') return { desktop: tr('jogo.aldeias.interactLabel.minerar'), touch: tr('jogo.aldeias.interactLabel.minerar') };
    if (t.kind === 'mapa31') return { desktop: t.rotulo, touch: t.toque };
    if (t.kind === 'ground') {
      const g = GROUNDS[t.id];
      return this.training?.active
        ? { desktop: tr('jogo.aldeias.interactLabel.parar_treino'), touch: tr('jogo.aldeias.interactLabel.parar') }
        : { desktop: tr('jogo.aldeias.interactLabel.treino', { nome: g.name, trains: g.trains }), touch: tr('jogo.aldeias.interactLabel.treinar') };
    }
    return { desktop: tr('jogo.aldeias.interactLabel.colher_frutas'), touch: tr('jogo.aldeias.interactLabel.colher') };
  }

  interact(this: Game): void {
    const t = this.interactTarget;
    const s = this.session;
    if (!t || !s) return;
    if (t.kind === 'ground') {
      if (this.training?.active) {
        this.training.cancel();
        this.toast(tr('jogo.aldeias.interact.treino_cancelado'), 'info');
        return;
      }
      const runs = runsToday(s.monster, t.id, s.clock);
      this.training?.start(t.id, runSeed(s.monster, t.id, runs + (s.monster.trainingLog.best[t.id] ?? 0) * 7));
      if (runs > 0) this.toast(tr('jogo.aldeias.interact.vez_hoje_neste_treino', { valor: runs + 1 }), 'info');
      return;
    }
    if (t.kind === 'bush') {
      const got = harvestBush(s, t.bush.id);
      if (got > 0) {
        this.toast(tr('jogo.aldeias.interact.fruta_doce', { got }), 'good');
        this.overlay.float(`+${got} 🍑`, 'float-good', t.bush.x, t.bush.y + 1.4, t.bush.z);
        this.audio.click();
        this.setBushReady((id) => bushReady(s, id));
      } else {
        this.toast(tr('jogo.aldeias.interact.bolsa_esta_cheia'), 'warn');
      }
      return;
    }
    if (t.kind === 'mapa31') {
      this.interagirMapa31(t.acao);
      return;
    }
    if (t.kind === 'forge') {
      this.openMenuScreen(this.forgeScreen);
      return;
    }
    if (t.kind === 'board') {
      this.useBoard();
      return;
    }
    if (t.kind === 'vboard') {
      this.useBoard(t.id);
      return;
    }
    if (t.kind === 'altar') {
      this.useAltar(t.id);
      return;
    }
    if (t.kind === 'duelo') {
      this.tryStartDuel();
      return;
    }
    if (t.kind === 'fenda') {
      this.menuDaFenda(nextRiftTier(s));
      return;
    }
    if (t.kind === 'estacao') {
      this.abrirTelaConteudo('receitas');
      return;
    }
    if (t.kind === 'selvagem') {
      this.ajudarSelvagemAqui(t.id);
      return;
    }
    if (t.kind === 'totem') {
      this.openMenuScreen(this.mapScreen);
      this.mapScreen.note(tr('jogo.aldeias.interact.totem_toque_num_totem', { nome: TOTEMS[t.id].name }));
      return;
    }
    if (t.kind === 'vein') {
      const got = mineVein(s, t.vein);
      if (got.length) {
        this.questEvents({ type: 'mine' });
        this.overlay.float(got.map(([id, q]) => `+${q} ${ITEMS[id].icon}`).join(' '), 'float-good', t.vein.x, t.vein.y + 1.6, t.vein.z);
        this.toast(tr('jogo.aldeias.interact.minerou', { lista: fmtLista(got.map(([id, q]) => `${q}× ${ITEMS[id].name}`)) }), 'good');
        this.audio.swing();
        this.p1.model.attack();
        this.setVeinReady((id) => veinReady(s, id));
      } else {
        this.toast(tr('jogo.aldeias.interact.bolsa_esta_cheia'), 'warn');
      }
      return;
    }
    this.talkTo(t.id);
  }

  /** Every NPC conversation: counts for "talk" objectives, then hands in what is ready, then the NPC's own dialog. */
  talkTo(this: Game, npc: NpcId): void {
    const s = this.p1.requireSession();
    this.aoConversarComMorador(npc);
    this.questEvents({ type: 'talk', npc });
    const ready = deliverableTo(s, npc);
    if (ready.length) {
      this.deliver(npc, ready[0]);
      return;
    }
    if (isVillager(npc)) this.talkToVillager(npc);
    else if (npc === 'guia') this.talkToGuide(0);
    else if (npc === 'ferreiro') this.talkToSmith();
    else if (npc === 'mercador') this.talkToMerchant();
    else this.talkToChief(npc);
  }

  talkToChief(this: Game, npc: NpcId): void {
    const s = this.p1.requireSession();
    const v = VILLAGE_IDS.find((id) => VILLAGES[id].chief === npc);
    const rep = v ? s.world.rep[v] : 0;
    const quests = this.questOption(npc);
    this.say(
      npc,
      `${CHIEF_GREETING[npc] ?? tr('jogo.aldeias.talkToChief.ola')}${v ? ` (${VILLAGES[v].name}: ${repRank(rep)}, ${rep}/${REP_MAX})` : ''}`,
      [...quests, { label: tr('jogo.aldeias.talkToChief.tchau'), action: 'sair', primary: !quests.length }],
      (a) => (a === 'missoes' ? this.offerQuests(npc) : this.closeMenu()),
    );
  }

  useBoard(this: Game, board: 'quadro' | VillageBoardId = 'quadro'): void {
    const s = this.p1.requireSession();
    const ready = deliverableTo(s, board);
    if (ready.length) this.deliver(board, ready[0]);
    else this.offerQuests(board);
  }

  /** Phase 22: a villager says what fits the hour, offers quests, and the miller hands out the barn's basket. */
  talkToVillager(this: Game, id: VillagerId): void {
    const s = this.p1.requireSession();
    const v = VILLAGER_HOME[id];
    const act = this.npcSpot.get(id)?.act ?? 'trabalho';
    if (!this.sandbox && addToSet(this.prof, 'vizinhos', id)) this.profileDirty = true;
    let text = VILLAGER_LINES[id][act];
    const day = dayOf(s.clock);
    if (id === 'moleiro' && (s.world.builds.vale ?? []).includes('celeiro') && s.world.gifts.vale !== day) {
      const got = addItem(s.inventory, 'frutaDoce', 3);
      if (got > 0) {
        s.world.gifts.vale = day;
        text = tr('jogo.aldeias.talkToVillager.celeiro_novo_voce_fruta', { got });
        this.toast(tr('jogo.aldeias.talkToVillager.fruta_doce_cesta_celeiro', { got }), 'good');
      }
    }
    const built = (s.world.builds[v] ?? []).map((b) => BUILD_INFO[b]?.name).filter(Boolean);
    if (built.length && act === 'praca') text += tr('jogo.aldeias.talkToVillager.ja_temos', { lista: built.join(', ') });
    const quests = this.questOption(id);
    this.say(id, text, [...quests, { label: tr('jogo.aldeias.talkToVillager.tchau'), action: 'sair', primary: !quests.length }], (a) =>
      a === 'missoes' ? this.offerQuests(id) : this.closeMenu(),
    );
  }

  talkToSmith(this: Game, text?: string): void {
    const s = this.p1.requireSession();
    const first = !s.flags.metSmith;
    s.flags.metSmith = true;
    this.say(
      'ferreiro',
      text ?? SMITH_GREETING[first ? 0 : 1],
      [
        { label: tr('jogo.aldeias.talkToSmith.usar_forja'), action: 'forja', primary: true },
        ...this.questOption('ferreiro').map((o) => ({ ...o, primary: false })),
        { label: tr('jogo.aldeias.talkToSmith.alguma_dica'), action: 'dica' },
        { label: tr('jogo.aldeias.talkToSmith.tchau'), action: 'sair' },
      ],
      (a) => {
        if (a === 'forja') this.openMenuScreen(this.forgeScreen);
        else if (a === 'missoes') this.offerQuests('ferreiro');
        else if (a === 'dica') this.talkToSmith(SMITH_TIPS[s.flags.guideTip++ % SMITH_TIPS.length]);
        else this.closeMenu();
      },
    );
  }

  say(this: Game, npc: NpcId, text: string, options: DialogOption[], onPick: (action: string) => void): void {
    const def = NPCS[npc];
    // Fase 37: a voz do morador (com a boca mexendo) e a opção "Amizade" na primeira fala da conversa.
    const ops = this.opcoesDaConversa(npc, options);
    this.openMenuScreen(this.dialog, () => this.dialog.open(def.name, def.role, text, ops, (a) => this.escolhaDaConversa(npc, a, onPick)));
    this.falarComVoz(npc, text);
  }

  talkToGuide(this: Game, step: number): void {
    const s = this.p1.requireSession();
    if (!s.flags.guideGift) {
      const last = step >= GUIDE_INTRO.length - 1;
      this.say(
        'guia',
        GUIDE_INTRO[step],
        [{ label: last ? tr('jogo.aldeias.talkToGuide.obrigado') : tr('jogo.aldeias.talkToGuide.continuar'), action: 'next', primary: true }],
        () => {
          if (!last) {
            this.talkToGuide(step + 1);
            return;
          }
          takeGuideGift(s);
          const items = GUIDE_GIFT.items.map(([id, q]) => `${q}× ${ITEMS[id].name}`).join(', ');
          this.closeMenu();
          this.toast(tr('jogo.aldeias.talkToGuide.recebeu_brilhos', { items, brilhos: GUIDE_GIFT.brilhos }), 'good');
          this.toast(tr('jogo.aldeias.talkToGuide.velho_tomo_tem_missao'), 'info');
          this.audio.jump();
        },
      );
      return;
    }
    const tip = GUIDE_TIPS[s.flags.guideTip % GUIDE_TIPS.length];
    s.flags.guideTip++;
    const quests = this.questOption('guia');
    this.say(
      'guia',
      tip,
      [
        ...quests,
        { label: tr('jogo.aldeias.talkToGuide.mais_dica'), action: 'dica', primary: !quests.length },
        { label: tr('jogo.aldeias.talkToGuide.tchau'), action: 'sair' },
      ],
      (a) => (a === 'missoes' ? this.offerQuests('guia') : a === 'dica' ? this.talkToGuide(0) : this.closeMenu()),
    );
  }

  talkToMerchant(this: Game): void {
    const s = this.p1.requireSession();
    const text = MERCHANT_GREETING[s.flags.metMerchant ? 1 : 0];
    s.flags.metMerchant = true;
    this.say(
      'mercador',
      text,
      [
        { label: tr('jogo.aldeias.talkToMerchant.ver_mercadorias'), action: 'loja', primary: true },
        ...this.questOption('mercador').map((o) => ({ ...o, primary: false })),
        { label: tr('jogo.aldeias.talkToMerchant.tchau'), action: 'sair' },
      ],
      (a) => {
        if (a === 'loja') this.openMenuScreen(this.shopScreen);
        else if (a === 'missoes') this.offerQuests('mercador');
        else this.closeMenu();
      },
    );
  }

  /** Walks a villager toward the routine stop of this hour (1.6 m/s), facing where it goes. */
  walkVillager(this: Game, id: VillagerId, s: Session, dt: number) {
    const spot = this.npcSpot.get(id)!;
    const goal = routineAt(id, hourOf(s.clock));
    spot.act = goal.act;
    const dx = goal.x - spot.x;
    const dz = goal.z - spot.z;
    const d = Math.hypot(dx, dz);
    if (d > 40) {
      // Far off (a save loaded, a jump in the clock): be there already.
      spot.x = goal.x;
      spot.z = goal.z;
      spot.walking = false;
    } else if (d > 0.15) {
      const step = Math.min(d, 1.6 * dt);
      spot.x += (dx / d) * step;
      spot.z += (dz / d) * step;
      spot.facing = Math.atan2(dx, dz);
      spot.walking = true;
    } else {
      spot.walking = false;
      const v = VILLAGES[VILLAGER_HOME[id]];
      const p = this.p1.body;
      const want = Math.hypot(p.x - spot.x, p.z - spot.z) < 6 ? Math.atan2(p.x - spot.x, p.z - spot.z) : Math.atan2(v.x - spot.x, v.z - spot.z);
      spot.facing += wrapAngle(want - spot.facing) * Math.min(1, dt * 4);
    }
    return spot;
  }

  /** "!" over whoever has a quest to give, "?" over whoever has one to receive. */
  refreshMarks(this: Game, s: Session): void {
    const markOf = (g: QuestGiver): string => (deliverableTo(s, g).length ? '❔' : offersFrom(s, g).some((o) => !o.block) ? '❗' : '');
    for (const [id, m] of this.npcMarks) {
      const t = markOf(id);
      if (m.textContent !== t) m.textContent = t;
    }
    for (const [v, m] of this.boardMarks) {
      const t = markOf(BOARD_OF[v]);
      if (m.textContent !== t) m.textContent = t;
    }
  }

  /** Shows the upgrades each village has built (and drops those it has not, after NG+). */
  syncUpgrades(this: Game, s: Session | null): void {
    const want = new Set<string>();
    if (s) for (const v of VILLAGE_IDS) for (const b of s.world.builds[v] ?? []) if (VILLAGE_BUILDS[v].includes(b)) want.add(`${v}:${b}`);
    for (const [key, u] of this.upgrades)
      if (!want.has(key)) {
        this.gfx.scene.remove(u.group);
        for (const c of this.upgradeColliders.get(key) ?? []) this.grid.remove(c);
        this.upgrades.delete(key);
        this.upgradeColliders.delete(key);
      }
    for (const key of want) {
      if (this.upgrades.has(key)) continue;
      const [v, b] = key.split(':') as [VillageId, string];
      const u = buildVillageUpgrade(b, VILLAGES[v], BUILD_SPOT[b] ?? { dx: 0, dz: 0 }, (x, z) => this.world.heightAt(x, z));
      this.upgrades.set(key, u);
      this.gfx.scene.add(u.group);
      const props = u.colliders.map((c): Prop => ({ kind: 'rocha', x: c.x, y: 0, z: c.z, scale: 1, rotation: 0, radius: c.r }));
      for (const c of props) this.grid.add(c);
      this.upgradeColliders.set(key, props);
    }
  }

  /** The active defense quest of the village the player stands in, if any. */
  defenseHere(this: Game, s: Session): { village: VillageId; quest: string; done: number; waves: number } | null {
    const p = this.p1.body;
    for (const [id, st] of Object.entries(s.world.quests)) {
      if (st.state !== 'ativa') continue;
      const d = questDef(id);
      const o = d?.objective;
      if (!d || o?.type !== 'defender') continue;
      const v = VILLAGES[o.village];
      if (Math.hypot(v.x - p.x, v.z - p.z) < v.radius) return { village: o.village, quest: id, done: st.progress, waves: o.waves };
    }
    return null;
  }

  waveAlive(this: Game): number[] {
    if (!this.wave) return [];
    return this.wave.ids.filter((id) => {
      const w = this.combat.find(id);
      return !!w && w.mode !== 'morto';
    });
  }

  /** Village defense: waves of angry wilds from the edge; leaving or fainting calls it off. */
  updateWave(this: Game, s: Session, dt: number): void {
    if (!this.wave) {
      if (this.fight || this.rift || this.duel || this.net?.joined) return;
      const here = this.defenseHere(s);
      if (!here) return;
      this.wave = { village: here.village, quest: here.quest, n: here.done, ids: [], pause: 3 };
      this.toast(tr('jogo.aldeias.updateWave.selvagens_vista_defenda_ondas', { nome: VILLAGES[here.village].name, waves: here.waves }), 'warn');
      this.audio.horn();
      return;
    }
    const wv = this.wave;
    const v = VILLAGES[wv.village];
    const p = this.p1.body;
    if (Math.hypot(v.x - p.x, v.z - p.z) > v.radius + 30) {
      this.cancelWave(tr('jogo.aldeias.updateWave.voce_saiu_defesa_ficou', { nome: v.name }));
      return;
    }
    const st = s.world.quests[wv.quest];
    const d = questDef(wv.quest);
    const total = d?.objective.type === 'defender' ? d.objective.waves : 3;
    if (!st || st.state !== 'ativa') {
      this.cancelWave(null);
      return;
    }
    if (wv.pause > 0) {
      wv.pause -= dt;
      if (wv.pause <= 0) this.spawnWave(s, wv, total);
      return;
    }
    if (wv.ids.length && !this.waveAlive().length) {
      wv.n++;
      wv.ids = [];
      this.questEvents({ type: 'wave', village: wv.village });
      if (wv.n >= total) {
        this.toast(tr('jogo.aldeias.updateWave.esta_salvo_fale_quem', { nome: v.name }), 'good');
        this.audio.fanfare();
        this.restoreZones();
        this.wave = null;
      } else {
        this.toast(tr('jogo.aldeias.updateWave.onda_vencida_outra_vem', { n: wv.n, total }), 'good');
        this.audio.defeat();
        wv.pause = 5;
      }
    }
  }

  spawnWave(this: Game, s: Session, wv: { village: VillageId; n: number; ids: number[] }, total: number): void {
    const v = VILLAGES[wv.village];
    const species = WILD_IDS.find((id) => WILD_SPECIES[id].biome === v.biome) ?? 'rasteiro';
    const count = Math.min(6, 3 + wv.n);
    const level = Math.max(1, s.monster.level - 1 + wv.n);
    // The village zone keeps wilds out: lift it while the wave lasts.
    this.combat.zones = VILLAGE_IDS.filter((id) => id !== wv.village).map((id) => ({ x: VILLAGES[id].x, z: VILLAGES[id].z, r: VILLAGES[id].radius }));
    const start = Math.random() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const a = start + (i / count) * Math.PI * 2;
      const x = v.x + Math.cos(a) * (v.radius + 6);
      const z = v.z + Math.sin(a) * (v.radius + 6);
      const w = this.combat.spawn(species, level, x, z, wv.n === total - 1 && i === 0);
      w.angry = 90;
      w.mode = 'perseguir';
      wv.ids.push(w.id);
    }
    this.toast(tr('jogo.aldeias.spawnWave.onda', { onda: wv.n + 1, total, n: count, nome: WILD_SPECIES[species].name }), 'warn');
  }

  cancelWave(this: Game, msg: string | null): void {
    const wv = this.wave;
    if (!wv) return;
    for (const id of wv.ids) this.combat.despawn(id);
    this.wave = null;
    this.restoreZones();
    if (msg) this.toast(msg, 'warn');
  }

  restoreZones(this: Game): void {
    this.combat.zones = VILLAGE_IDS.map((id) => ({ x: VILLAGES[id].x, z: VILLAGES[id].z, r: VILLAGES[id].radius }));
  }

  /** Phase 22 perks: the oven warms Vila Geada, the awnings shade the Oásis. */
  villagePerkTemp(this: Game, s: Session, x: number, z: number): number {
    const inside = (v: VillageId) => Math.hypot(VILLAGES[v].x - x, VILLAGES[v].z - z) < VILLAGES[v].radius;
    if (inside('geada') && (s.world.builds.geada ?? []).includes('forno')) return 14;
    if (inside('oasis') && (s.world.builds.oasis ?? []).includes('toldos')) return -10;
    return 0;
  }
}
