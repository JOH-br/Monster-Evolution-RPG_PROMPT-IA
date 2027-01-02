import { ITEMS } from '../data/items';
import { type Session } from '../systems/session';
import { type DialogOption } from '../ui/dialogBox';
import { el } from '../ui/dom';
import { dayOf } from '../systems/training';
import { GEAR_BASES } from '../data/gear';
import { Hero } from '../hero';
import { TOTEMS, VILLAGES, type VillageId } from '../data/places';
import type { QuestDef, QuestGiver } from '../data/quests';
import {
  acceptQuest,
  deliverableTo,
  giverName,
  offersFrom,
  progressText,
  questDef,
  questEvent,
  questTarget,
  questTick,
  turnInOf,
  turnInQuest,
  type QuestEvent,
} from '../systems/quests';
import { VILLAGE_OF_BOARD, isVillageBoard } from '../data/villageLife';
import { clockText, isNight, WEATHER } from '../systems/worldtime';
import { type CompassMarker } from '../ui/questHud';
import { BOARD_SPEAKER } from './comum';
import type { Game } from '../game';

import { t, L } from '../i18n';
/** Missões: ofertas, entrega, recompensas, eventos, rastreio no HUD e a escolta. Parte da classe Game: os métodos rodam com `this` = o jogo (veja docs/planos/fase-35.md). */
export class MissoesPart {
  /** "Missões (n)" for a dialog, when the giver has something to offer now. */
  questOption(this: Game, giver: QuestGiver): DialogOption[] {
    const n = offersFrom(this.p1.requireSession(), giver).filter((o) => !o.block).length;
    return n ? [{ label: t('jogo.missoes.questOption.missoes', { n }), action: 'missoes', primary: true }] : [];
  }

  /** The giver's list; a single offer goes straight to its pitch. */
  offerQuests(this: Game, giver: QuestGiver): void {
    const s = this.p1.requireSession();
    const list = offersFrom(s, giver);
    const open = list.filter((o) => !o.block);
    const later = list.filter((o) => o.block);
    if (open.length === 1 && !later.length) {
      this.offerQuest(giver, open[0].def);
      return;
    }
    const wait = later.map((o) => `${o.def.title} (${o.block!.replace(/\.$/, '').toLowerCase()})`).join('; ');
    const text = open.length
      ? t('jogo.missoes.offerQuests.ha_fazer', { valor: wait ? t('jogo.missoes.offerQuests.depois', { wait }) : '' })
      : giver === 'quadro' || isVillageBoard(giver)
        ? t('jogo.missoes.offerQuests.nenhum_pedido_novo_hoje')
        : wait
          ? t('jogo.missoes.offerQuests.ainda_nao_tenho_nada', { wait })
          : t('jogo.missoes.offerQuests.por_enquanto_nada_obrigado');
    this.speak(
      giver,
      text,
      [
        ...open.slice(0, 4).map((o, i) => ({ label: o.def.title, action: `q:${o.def.id}`, primary: i === 0 })),
        { label: t('jogo.missoes.offerQuests.voltar'), action: 'sair', primary: !open.length },
      ],
      (a) => {
        const d = a.startsWith('q:') ? questDef(a.slice(2)) : null;
        if (d) this.offerQuest(giver, d);
        else this.closeMenu();
      },
    );
  }

  offerQuest(this: Game, giver: QuestGiver, d: QuestDef): void {
    const s = this.p1.requireSession();
    this.speak(
      giver,
      t('jogo.missoes.offerQuest.objetivo_recompensa', { intro: d.intro, summary: d.summary, rewardText: this.rewardText(d) }),
      [
        { label: t('jogo.missoes.offerQuest.aceitar'), action: 'aceitar', primary: true },
        { label: t('jogo.missoes.offerQuest.agora_nao'), action: 'sair' },
      ],
      (a) => {
        this.closeMenu();
        if (a !== 'aceitar') return;
        const r = acceptQuest(s, d.id);
        this.toast(r.message, r.ok ? 'good' : 'warn');
        if (!r.ok) return;
        this.audio.jump();
        for (const done of questTick(s, this.p1.body.x, this.p1.body.z)) this.questReady(done);
        this.refreshQuestHud(this.p1);
        this.saveNow();
        this.aoAceitarMissao(d);
      },
    );
  }

  rewardText(this: Game, d: QuestDef): string {
    const r = d.rewards;
    const scale = d.kind === 'diaria' ? 1 + this.p1.requireSession().monster.level * 0.12 : 1;
    const parts = [`${Math.round(r.xp * scale)} XP`, `${Math.round(r.brilhos * scale)} ✦`];
    for (const [id, q] of r.items ?? []) parts.push(`${q}× ${ITEMS[id].name}`);
    if (r.skillPoints) parts.push(t('jogo.missoes.rewardText.ponto_habilidade', { n: r.skillPoints }));
    if (r.recipe) parts.push(`molde: ${GEAR_BASES[r.recipe].name}`);
    for (const [v, n] of Object.entries(r.rep ?? {})) parts.push(t('jogo.missoes.rewardText.reputacao', { n, nome: VILLAGES[v as VillageId].name }));
    parts.push(...this.recompensasConteudo(r));
    return parts.join(', ');
  }

  /** Turns a quest in right away (rewards are never lost to a closed dialog), then thanks the player. */
  deliver(this: Game, giver: QuestGiver, d: QuestDef, pick?: number): void {
    const h = this.p1;
    const s = h.requireSession();
    const ch = d.choice;
    if (ch && pick === undefined) {
      // Phase 22: the conversation asks first; the answer picks the extra reward.
      // Fase 37: uma opção com condição fechada aparece com o motivo e não pode ser escolhida.
      const ops = this.opcoesDaEscolha(d);
      this.speak(giver, ch.prompt, ops.options, (a) => {
        const i = a.startsWith('c:') ? Number(a.slice(2)) : ops.primeiraAberta;
        if (ops.fechadas.has(i)) {
          this.toast(ops.fechadas.get(i)!, 'warn');
          this.deliver(giver, d);
          return;
        }
        this.deliver(giver, d, i);
      });
      return;
    }
    const r = turnInQuest(s, d.id, giver, pick ?? 0);
    if (!r.ok) {
      this.toast(r.message, 'warn');
      return;
    }
    this.count('missoes');
    if (d.kind === 'diaria') this.count('diarias');
    if (d.id.startsWith('v:')) this.count('pedidos');
    if (ch) {
      this.count('escolhas');
      r.message = ch.options[Math.max(0, Math.min(ch.options.length - 1, pick ?? 0))].reply;
    }
    this.syncUpgrades(s);
    this.grantXp(h, r.xp ?? 0);
    if (d.objective.type === 'construir') this.audio.build();
    else this.audio.fanfare();
    this.refreshSpells(h, true);
    this.toast(
      t('jogo.missoes.deliver.missao_entregue_xp', {
        dTitle: d.title,
        xp: r.xp,
        valor: r.rewards?.brilhos ?? 0,
        valor2: r.notes?.length ? `, ${r.notes.join(', ')}` : '',
      }),
      'good',
    );
    this.saveNow();
    const more = deliverableTo(s, giver).length > 0;
    const offers = offersFrom(s, giver).some((o) => !o.block);
    this.speak(
      giver,
      r.message,
      [
        {
          label: more ? t('jogo.missoes.deliver.tenho_mais') : offers ? t('jogo.missoes.deliver.tem_mais_alguma_coisa') : t('jogo.missoes.deliver.nada'),
          action: 'ok',
          primary: true,
        },
      ],
      () => {
        const next = deliverableTo(s, giver);
        // Fase 37: a cena da missão (e, no fim da campanha, a do final) vem antes da próxima conversa.
        if (this.aoEntregarMissao(d)) return;
        if (next.length) this.deliver(giver, next[0]);
        else if (offers) this.offerQuests(giver);
        else this.closeMenu();
      },
    );
  }

  /** Dialog for an NPC or the board. */
  speak(this: Game, giver: QuestGiver, text: string, options: DialogOption[], onPick: (action: string) => void): void {
    if (giver !== 'quadro' && !isVillageBoard(giver)) {
      this.say(giver, text, options, onPick);
      return;
    }
    const name = giver === 'quadro' ? BOARD_SPEAKER.name : t('jogo.missoes.speak.quadro', { nome: VILLAGES[VILLAGE_OF_BOARD[giver]].name });
    const role = giver === 'quadro' ? BOARD_SPEAKER.role : t('jogo.missoes.speak.pedidos_aldeia');
    this.openMenuScreen(this.dialog, () => this.dialog.open(name, role, text, options, onPick));
  }

  questEvents(this: Game, ev: QuestEvent, h: Hero = this.p1): void {
    const s = h.session;
    if (!s) return;
    for (const d of questEvent(s, ev)) this.questReady(d);
  }

  questReady(this: Game, d: QuestDef): void {
    this.toast(t('jogo.missoes.questReady.pronto_volte', { dTitle: d.title, giverName: giverName(turnInOf(d)) }), 'good');
    this.audio.click();
    this.refreshQuestHud(this.p1);
  }

  /** Pipo follows the escort; the escort tag floats over him. */
  updateEscortModel(this: Game, s: Session | null, px: number, pz: number): void {
    const e = s?.world.escort ?? null;
    this.pipo.visible = !!e && this.mode !== 'title' && this.mode !== 'creating';
    if (!e || !this.pipo.visible) {
      if (this.overlay.has('pipo')) this.overlay.remove('pipo');
      return;
    }
    const y = Math.max(this.world.heightAt(e.x, e.z), this.world.waterLevel - 0.3);
    const step = this.pipoLast ? Math.hypot(e.x - this.pipoLast.x, e.z - this.pipoLast.z) : 0;
    this.pipoLast = { x: e.x, z: e.z };
    this.pipo.position.set(e.x, y, e.z);
    this.pipo.rotation.y = Math.atan2(px - e.x, pz - e.z);
    this.pipoModel.animate(1 / 60, {
      speedNorm: Math.min(2, (step * 60) / 3),
      grounded: true,
      swimming: false,
      landed: false,
      look: { x: px, y: y + 0.9, z: pz },
      mood: 'neutro',
    });
    if (!this.overlay.has('pipo')) this.overlay.set('pipo', el('div', { class: 'place-tag escort-tag' }, L('jogo.missoes.updateEscortModel.pipo')), 40);
    this.overlay.move('pipo', e.x, y + 1.6, e.z);
  }

  /** Compass every frame; tracker and clock on the HUD tick. */
  refreshQuestHud(this: Game, h: Hero, compassOnly = false): void {
    const s = h.session;
    if (!s) return;
    const p = h.body;
    const w = s.world;
    const target = w.tracked ? questTarget(s, w.tracked) : null;
    const markers: CompassMarker[] = [];
    if (target) markers.push({ x: target.x, z: target.z, icon: '◆', label: target.label, main: true });
    for (const id of w.totems) markers.push({ x: TOTEMS[id].x, z: TOTEMS[id].z, icon: '🔥', label: TOTEMS[id].name });
    for (const id of w.villages) markers.push({ x: VILLAGES[id].x, z: VILLAGES[id].z, icon: '🏘️', label: VILLAGES[id].name });
    if (w.escort) markers.push({ x: w.escort.x, z: w.escort.z, icon: '🎒', label: t('jogo.missoes.refreshQuestHud.pipo') });
    this.questHud.updateCompass(h.rig.yaw, p.x, p.z, markers);
    if (compassOnly) return;
    const d = w.tracked ? questDef(w.tracked) : null;
    this.questHud.setTracker(
      d && w.quests[d.id] ? { title: d.title, line: progressText(s, d), distance: target ? Math.hypot(target.x - p.x, target.z - p.z) : null } : null,
    );
    const wd = WEATHER[this.weather];
    this.questHud.setClock(
      t('jogo.missoes.refreshQuestHud.dia', { valor: isNight(s.clock) ? '🌙' : wd.icon, clockText: clockText(s.clock), valor2: dayOf(s.clock) + 1 }),
    );
  }
}
