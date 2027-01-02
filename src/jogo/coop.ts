import { CORE_IDS } from '../data/cores';
import { type ActionId } from '../input/bindings';
import { hatch } from '../systems/monster';
import { baseMods } from '../systems/body';
import { createSession, effectiveStats, type Session } from '../systems/session';
import { el } from '../ui/dom';
import { type SpellDef } from '../data/spells';
import {
  duelForfeit,
  duelHit,
  duelLive,
  goDown,
  inRing,
  isDown,
  MAX_PLAYERS,
  REVIVE_GRACE,
  REVIVE_HP,
  REVIVE_RANGE,
  splitViewports,
  startDuel,
  stepDown,
} from '../systems/coop';
import { type CoopView, type GuestSource } from '../ui/coopScreen';
import { type CoopCardView } from '../ui/coopHud';
import { critChance, maxEnergyFor, meleePower, rollHit, spellPower } from '../systems/combat';
import { listSlots, makeSave, readSave, writeSave, type SlotId } from '../systems/save';
import { Hero } from '../hero';
import { GUEST_ACTIONS, MENU_ACTIONS } from './comum';
import type { Game } from '../game';

/** Co-op local: convidados, desmaio e resgate, HUD dos convidados e duelo. Parte da classe Game: os métodos rodam com `this` = o jogo (veja docs/planos/fase-35.md). */
export class CoopPart {
  heroAt(this: Game, i: number): Hero {
    const h = this.heroes[i];
    return h?.session ? h : this.p1;
  }

  standing(this: Game, h: Hero): boolean {
    return !!h.session && !isDown(h.downState) && h.session.monster.hp > 0;
  }

  /** Toast prefix for a guest ("J2: "); nothing for J1. */
  who(this: Game, h: Hero): string {
    return h.index === 0 ? '' : `${h.tag}: `;
  }

  guestOnPad(this: Game, pad: number): Hero | null {
    return this.heroes.find((h) => h.index > 0 && !!h.session && h.pad === pad) ?? null;
  }

  coopView(this: Game): CoopView {
    const inGame = new Set(this.players.filter((h) => h.saves).map((h) => h.slot));
    const slots = this.sandbox
      ? []
      : listSlots(this.store)
          .filter((x) => x.slot !== 'sandbox' && !inGame.has(x.slot))
          .map((x) => ({
            slot: x.slot as 1 | 2 | 3,
            label: x.summary ? `${x.summary.name} · Nv ${x.summary.level}` : 'vazio (monstro novo)',
            free: !x.summary,
          }));
    return {
      touch: this.device.touch,
      sandbox: this.sandbox,
      players: this.players.map((h) => ({
        index: h.index,
        name: h.monster!.name,
        level: h.monster!.level,
        input: h.index === 0 ? 'teclado, mouse e controles livres' : h.remote ? 'rede local' : `controle ${(h.pad ?? 0) + 1}`,
        slot: h.remote ? 'save no aparelho dele' : h.saves ? `slot ${h.slot}` : 'teste, não salva',
      })),
      slots,
      pads: [...this.pads.keys()].filter((i) => !this.guestOnPad(i)).map((i) => ({ index: i, label: `Controle ${i + 1}` })),
      lan: !this.sandbox && this.players.length < MAX_PLAYERS && typeof RTCPeerConnection !== 'undefined',
    };
  }

  /** A guest joins with their own save (or a stand-in in the sandbox) on a gamepad. */
  joinGuest(this: Game, source: GuestSource, pad: number): string | null {
    const host = this.session;
    if (this.device.touch) return 'A tela dividida não existe no celular.';
    if (!host) return 'Comece uma partida antes.';
    if (this.players.length >= MAX_PLAYERS) return 'O jogo está cheio.';
    if (this.guestOnPad(pad)) return 'Esse controle já tem dono.';
    let session: Session;
    let slot: SlotId;
    let saves = true;
    const fresh = (seed: number, name: string): Session => {
      const m = hatch(CORE_IDS[seed % CORE_IDS.length], (Date.now() ^ (seed * 7919)) >>> 0);
      m.name = name;
      return createSession(m);
    };
    if (source === 'teste') {
      if (!this.sandbox) return 'Monstros de teste só no sandbox.';
      session = fresh(this.heroes.length, `Parceiro ${this.players.length + 1}`);
      slot = 'sandbox';
      saves = false;
    } else {
      if (this.sandbox) return 'No sandbox, só monstros de teste (o sandbox não mexe nos saves).';
      if (this.players.some((h) => h.saves && h.slot === source)) return 'Esse save já está no jogo.';
      session = readSave(this.store, source)?.session ?? fresh(source, `Parceiro ${source}`);
      slot = source;
    }
    const h = this.seat(session, slot, saves, pad);
    this.pads.get(pad)?.reset();
    this.saveNow();
    this.toast(`${h.tag} entrou: ${h.monster!.name} (Nv ${h.monster!.level}).`, 'good');
    this.count('coop');
    return null;
  }

  /** Puts a guest monster in the world next to J1 (local pad or LAN). */
  seat(this: Game, session: Session, slot: SlotId, saves: boolean, pad: number | null): Hero {
    // The world's time is J1's.
    session.clock = this.p1.requireSession().clock;
    let h = this.heroes.find((x) => x.index > 0 && !x.session);
    if (!h) {
      h = new Hero(this.heroes.length);
      this.heroes.push(h);
    }
    h.session = session;
    h.slot = slot;
    h.saves = saves;
    h.pad = pad;
    h.downState.down = 0;
    h.downState.revive = 0;
    h.invuln = 0;
    h.conditions = [];
    h.resting = false;
    h.lock = null;
    h.spells = [];
    h.skillKey = '';
    h.camera ??= this.gfx.makeCamera();
    const m = session.monster;
    h.model.setGenome(this.heroGenome(h, m));
    this.applyStageScale(h);
    h.body.applyBase(baseMods(m.base));
    const p = this.p1.body;
    const side = p.facing + Math.PI / 2;
    h.body.placeAt(p.x + Math.sin(side) * 2 * h.index, p.z + Math.cos(side) * 2 * h.index, this.world, p.facing);
    h.rig.pitch = 0.32;
    h.rig.distance = 7.5;
    h.rig.snapBehind(p.facing);
    h.model.root.visible = true;
    this.gfx.scene.add(h.model.root);
    this.overlay.set(`hero-${h.index}`, el('div', { class: `hero-tag hero-${h.index}` }, `${h.tag} · ${m.name}`), 60);
    this.refreshSpells(h, true);
    h.remote = false;
    h.warp++;
    return h;
  }

  /** A guest goes home: their save is written, their monster leaves the world. */
  leaveGuest(this: Game, index: number, quiet = false): void {
    const h = this.heroes[index];
    if (!h?.session || index === 0) return;
    if (h.saves) {
      const p = h.body;
      writeSave(this.store, makeSave(h.session, { x: p.x, z: p.z, facing: p.facing }, Date.now()), h.slot);
    }
    if (this.duel?.players.includes(index)) {
      duelForfeit(this.duel, index);
      this.endDuel();
    }
    h.session = null;
    h.pad = null;
    h.downState.down = 0;
    h.downState.revive = 0;
    h.lock = null;
    this.overlay.remove(`lock-on-${index}`);
    this.gfx.scene.remove(h.model.root);
    this.overlay.remove(`hero-${index}`);
    if (!quiet) this.toast(`${h.tag} saiu do jogo.`, 'info');
  }

  onGuestAction(this: Game, h: Hero, action: ActionId): void {
    if (this.mode !== 'playing' || isDown(h.downState)) return;
    if (h.remote) {
      if (GUEST_ACTIONS.has(action)) this.asFor(h, () => this.onAction(action, h));
      else if (action === 'interagir' && !this.duel && inRing(h.body.x, h.body.z)) this.tryStartDuel();
      return;
    }
    if (GUEST_ACTIONS.has(action)) this.onAction(action, h);
    else if (action === 'interagir') {
      if (!this.duel && inRing(h.body.x, h.body.z)) this.tryStartDuel();
    } else if (action === 'pausar') this.pauseGame();
    else if (MENU_ACTIONS.has(action)) this.toast(`${h.tag}: os menus ficam com o J1.`, 'info');
  }

  /** HP hit zero: in co-op the hero goes down and waits for a partner; alone (or all down) it faints. */
  knockOut(this: Game, h: Hero): void {
    const others = this.players.filter((o) => o !== h && this.standing(o)).length;
    if (goDown(h.downState, others)) {
      h.resting = false;
      h.lock = null;
      this.overlay.remove(`lock-on-${h.index}`);
      this.audio.hurt();
      this.toast(`${h.tag} ${h.monster!.name} caiu! Um parceiro perto por 3 s reergue.`, 'bad', 'todos');
      return;
    }
    // Nobody left standing: the whole team faints (the first faint resets the wilds and the boss).
    const downed = this.players.filter((o) => o !== h && isDown(o.downState));
    this.faint(h);
    for (const o of downed) this.faint(o);
  }

  updateDowned(this: Game, dt: number): void {
    const players = this.players;
    for (const h of players) {
      if (!isDown(h.downState)) continue;
      const others = players.filter((o) => o !== h && this.standing(o));
      const helpers = others.filter((o) => Math.hypot(o.body.x - h.body.x, o.body.z - h.body.z) <= REVIVE_RANGE).length;
      const r = stepDown(h.downState, helpers, others.length, dt);
      const m = h.monster!;
      if (r === 'reviveu') {
        m.hp = Math.max(1, Math.round(m.maxHp * REVIVE_HP));
        h.invuln = REVIVE_GRACE;
        h.model.celebrate();
        this.audio.jump();
        this.toast(`${h.tag} ${m.name} voltou à luta!`, 'good', 'todos');
      } else if (r === 'desmaiou') this.faint(h);
    }
  }

  updateCoopHud(this: Game): void {
    const screens = this.screens;
    // One view: only a downed banner (LAN partners, or a remote device).
    const players = screens.length < 2 ? screens.filter((h) => isDown(h.downState)) : screens;
    if (!players.length) {
      this.coopHud.clear();
      return;
    }
    const rects =
      screens.length < 2
        ? [{ x: 0, y: 0, w: window.innerWidth, h: window.innerHeight }]
        : splitViewports(players.length, window.innerWidth, window.innerHeight);
    const d = this.duel;
    const cards: CoopCardView[] = players.map((h, k) => {
      const s = h.requireSession();
      const m = s.monster;
      const di = d ? d.players.indexOf(h.index) : -1;
      return {
        index: h.index,
        name: m.name,
        level: m.level,
        hp: m.hp,
        maxHp: m.maxHp,
        energy: s.energy,
        maxEnergy: maxEnergyFor(effectiveStats(s)),
        down: h.downState.down,
        revive: h.downState.revive,
        duel: d && di >= 0 ? d.hp[di] / Math.max(1, d.max[di]) : null,
        rect: rects[k],
      };
    });
    this.coopHud.update(cards);
  }

  tryStartDuel(this: Game): void {
    if (this.duel) return;
    const inside = this.players.filter((h) => this.standing(h) && inRing(h.body.x, h.body.z));
    if (inside.length < 2) {
      this.toast('Duelo: pelo menos dois jogadores dentro do ringue.', 'info');
      return;
    }
    this.duel = startDuel(
      inside.map((h) => h.index),
      inside.map((h) => h.monster!.maxHp),
    );
    this.audio.growl();
    this.toast(`Duelo: ${inside.map((h) => h.tag).join(' × ')}! Sair do ringue é desistir. Começa em 3…`, 'warn', 'todos');
  }

  updateDuel(this: Game, dt: number): void {
    const d = this.duel;
    this.combat.heroTargets = null;
    if (!d) return;
    if (d.countdown > 0) {
      const before = Math.ceil(d.countdown);
      d.countdown -= dt;
      const now = Math.ceil(Math.max(0, d.countdown));
      if (now !== before) this.toast(now > 0 ? `${now}…` : 'Lutem!', now > 0 ? 'info' : 'warn', 'todos');
    }
    d.players.forEach((i, k) => {
      const h = this.heroes[i];
      if (d.winner !== null || d.hp[k] <= 0) return;
      if (!h?.session || isDown(h.downState) || !inRing(h.body.x, h.body.z)) {
        if (h?.session) this.toast(`${h.tag} saiu do ringue e desistiu.`, 'info', 'todos');
        duelForfeit(d, i);
      }
    });
    if (d.winner !== null || d.hp.filter((v) => v > 0).length <= 1) {
      this.endDuel();
      return;
    }
    if (duelLive(d)) {
      this.combat.heroTargets = d.players
        .filter((_, k) => d.hp[k] > 0)
        .map((i) => {
          const b = this.heroes[i].body;
          return { index: i, x: b.x, y: b.y + 0.8, z: b.z };
        });
    }
  }

  endDuel(this: Game): void {
    const d = this.duel;
    if (!d) return;
    this.duel = null;
    this.combat.heroTargets = null;
    const w = d.winner !== null ? this.heroes[d.winner] : null;
    if (w?.session) {
      w.model.celebrate();
      this.toast(`🏆 ${w.tag} ${w.monster!.name} venceu o duelo!`, 'good', 'todos');
      this.count('duelos');
    } else this.toast('Duelo sem vencedor.', 'info');
    this.audio.defeat();
  }

  /** The nearest opponent within reach in a live duel (for melee and aiming). */
  duelFoe(this: Game, h: Hero, range: number): { x: number; z: number; index: number } | null {
    const d = this.duel;
    if (!d || !duelLive(d) || !d.players.includes(h.index)) return null;
    let best: { x: number; z: number; index: number } | null = null;
    let bestD = range;
    d.players.forEach((i, k) => {
      if (i === h.index || d.hp[k] <= 0) return;
      const b = this.heroes[i].body;
      const dist = Math.hypot(b.x - h.body.x, b.z - h.body.z);
      if (dist <= bestD) {
        bestD = dist;
        best = { x: b.x, z: b.z, index: i };
      }
    });
    return best;
  }

  duelDefense(this: Game, i: number): number {
    const s = this.heroes[i].requireSession();
    return effectiveStats(s).defesa * (1 + baseMods(s.monster.base).defense);
  }

  /** Duel damage only touches the duel HP: losing costs nothing. A dodge still dodges. */
  duelDamage(this: Game, i: number, amount: number): void {
    const d = this.duel;
    const h = this.heroes[i];
    if (!d || !duelLive(d) || !h?.session) return;
    if (h.invuln > 0) {
      this.overlay.float('Esquivou!', 'float-good', h.body.x, h.body.y + 1.8, h.body.z, 0.8);
      return;
    }
    const k = d.players.indexOf(i);
    const before = d.hp[k];
    const ended = duelHit(d, i, amount);
    this.overlay.float(`-${before - d.hp[k]}`, 'float-hit', h.body.x, h.body.y + 1.8, h.body.z);
    h.model.hurt();
    this.audio.hit(false);
    if (ended) this.endDuel();
  }

  duelSpell(this: Game, owner: number, target: number, spell: SpellDef): void {
    const h = this.heroes[owner];
    if (!h?.session) return;
    const s = h.session;
    const stats = effectiveStats(s);
    const base = spell.uses === 'forca' ? meleePower(stats, s.monster.level) : spellPower(stats, s.monster.level);
    const hit = rollHit(base * spell.power, this.duelDefense(target), 1, critChance(stats), this.hitRng);
    this.duelDamage(target, hit.amount);
  }
}
