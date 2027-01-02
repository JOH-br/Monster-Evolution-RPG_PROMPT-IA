import { wrapAngle } from '../core/math';
import { type ActionId } from '../input/bindings';
import { bodyStage, type MonsterState } from '../systems/monster';
import { baseMods } from '../systems/body';
import { createSession, effectiveStats, type Session } from '../systems/session';
import { el } from '../ui/dom';
import { BOSSES } from '../data/bosses';
import { type BossFight } from '../systems/boss';
import { isDown, MAX_PLAYERS } from '../systems/coop';
import { LanPeer } from '../net/peer';
import {
  INPUT_HZ,
  NET_VERSION,
  plausibleMove,
  readClientMsg,
  readHostMsg,
  SNAPSHOT_HZ,
  takeToken,
  MAX_ACTIONS_PER_SECOND,
  type ClientMsg,
  type HostMsg,
} from '../net/protocol';
import { joinLink, unpackSignal } from '../net/signal';
import { maxEnergyFor } from '../systems/combat';
import { listSlots, makeSave, parseSave, sanitizeSession, slotKey, writeSave } from '../systems/save';
import { Hero } from '../hero';
import { STAGE_SCALE, SPAWN, GUEST_ACTIONS, type RemoteLink, type NetClient } from './comum';
import type { Game } from '../game';

import { t as tr } from '../i18n';
/** Rede local (LAN): hospedar, entrar, mensagens, retratos do estado e saída da sala. Parte da classe Game: os métodos rodam com `this` = o jogo (veja docs/planos/fase-35.md). */
export class RedePart {
  /** Pause › Co-op local › Convidar pela rede: one invitation at a time. */
  openLanHost(this: Game): void {
    if (this.sandbox) return;
    this.openMenuScreen(this.lanScreen, () =>
      this.lanScreen.openHost({
        invite: async () => {
          this.lanInvite?.close();
          const peer = new LanPeer();
          this.lanInvite = peer;
          this.adoptPeer(peer);
          const code = await peer.offer();
          return { code, link: joinLink(location.href, code) };
        },
        connect: async (answer) => {
          const peer = this.lanInvite;
          if (!peer) return tr('jogo.rede.openLanHost.gere_convite_primeiro');
          if (this.players.length >= MAX_PLAYERS) return tr('jogo.rede.openLanHost.jogo_esta_cheio');
          if (!unpackSignal(answer)) return tr('jogo.rede.openLanHost.essa_resposta_nao_esta');
          try {
            await peer.accept(answer);
          } catch (e) {
            return e instanceof Error ? e.message : tr('jogo.rede.openLanHost.nao_deu_usar_essa');
          }
          return null;
        },
        close: () => this.closeMenu(),
      }),
    );
  }

  adoptPeer(this: Game, peer: LanPeer): void {
    peer.onMessage = (raw) => this.onClientMessage(peer, raw);
    peer.onClose = () => this.dropRemote(peer);
    peer.onOpen = () => {
      // The other side has a few seconds to say which monster it brings.
      window.setTimeout(() => {
        if (peer.state === 'aberto' && ![...this.remoteLinks.values()].some((l) => l.peer === peer)) peer.close();
      }, 15000);
    };
  }

  onClientMessage(this: Game, peer: LanPeer, raw: string): void {
    const m = readClientMsg(raw);
    if (!m) return;
    const entry = [...this.remoteLinks].find(([, l]) => l.peer === peer);
    if (!entry) {
      if (m.t === 'ola' && peer === this.lanInvite) this.joinRemote(peer, m);
      return;
    }
    const [h, link] = entry;
    if (m.t === 'pos') this.remotePose(h, link, m);
    else if (m.t === 'acao') {
      if (takeToken(link.bucket, performance.now())) this.onGuestAction(h, m.a as ActionId);
    } else if (m.t === 'tchau') this.dropRemote(peer);
  }

  /** A remote monster arrives: its save is checked like an imported one and it joins next to J1. */
  joinRemote(this: Game, peer: LanPeer, m: Extract<ClientMsg, { t: 'ola' }>): void {
    const refuse = (motivo: string) => {
      peer.send({ t: 'fim', motivo });
      window.setTimeout(() => peer.close(), 300);
      if (this.lanScreen.visible) this.lanScreen.setStatus(motivo);
    };
    if (m.v !== NET_VERSION) return refuse(tr('jogo.rede.joinRemote.versoes_diferentes_jogo_atualizem'));
    if (!this.session || this.sandbox) return refuse(tr('jogo.rede.joinRemote.sala_fechou'));
    if (this.players.length >= MAX_PLAYERS) return refuse(tr('jogo.rede.joinRemote.sala_esta_cheia'));
    const data = parseSave(m.save);
    if (!data) return refuse(tr('jogo.rede.joinRemote.save_desse_monstro_nao'));
    this.lanInvite = null;
    const h = this.seat(data.session, 1, false, null);
    h.remote = true;
    const now = performance.now();
    this.remoteLinks.set(h, {
      peer,
      last: { x: h.body.x, z: h.body.z, at: now },
      metres: 0,
      bucket: { tokens: MAX_ACTIONS_PER_SECOND, at: now },
      mergeWarned: false,
      warp: h.warp,
    });
    peer.send({ t: 'bemvindo', i: h.index });
    this.lanRosterKey = '';
    this.lanSnapT = 0;
    this.sendYou(h);
    const msg = tr('jogo.rede.joinRemote.nv_entrou_pela_rede', { tag: h.tag, nome: h.monster!.name, level: h.monster!.level });
    this.toast(msg, 'good', 'todos');
    if (this.lanScreen.visible) this.lanScreen.setStatus(tr('jogo.rede.joinRemote.pode_fechar_esta_tela', { msg }));
  }

  /** Where a remote monster says it is: believable moves are taken, the rest snaps it back. */
  remotePose(this: Game, h: Hero, link: RemoteLink, m: Extract<ClientMsg, { t: 'pos' }>): void {
    if (isDown(h.downState) || !h.session) return;
    // Sent before the host last moved this monster (respawn, snap, a refused jump): stale.
    if (m.k !== h.warp) return;
    const now = performance.now();
    const p = h.body;
    if (link.warp !== h.warp) {
      link.warp = h.warp;
      link.last = { x: p.x, z: p.z, at: now - 50 };
    }
    if (!plausibleMove(link.last, m, (now - link.last.at) / 1000)) {
      h.warp++;
      link.warp = h.warp;
      link.last = { x: p.x, z: p.z, at: now };
      return;
    }
    const x = this.world.clampToBounds(m.x);
    const z = this.world.clampToBounds(m.z);
    const ground = this.world.heightAt(x, z);
    link.metres += Math.hypot(x - p.x, z - p.z);
    p.x = x;
    p.z = z;
    p.y = Math.min(ground + 40, Math.max(Math.min(ground, this.world.waterLevel) - 3, m.y));
    p.facing = m.f;
    p.vx = Math.sin(m.f) * m.s;
    p.vz = Math.cos(m.f) * m.s;
    p.grounded = m.g;
    p.inWater = m.w;
    h.rig.yaw = m.cy;
    link.last = { x, z, at: now };
  }

  /** A remote monster's survival, buffs and training run here, on the host. */
  moveRemote(this: Game, g: Hero, simDt: number): void {
    const s = g.requireSession();
    const link = this.remoteLinks.get(g);
    const metres = link?.metres ?? 0;
    if (link) link.metres = 0;
    if (!isDown(g.downState)) this.asFor(g, () => this.updateMonster(g, simDt, metres));
    s.clock = this.p1.requireSession().clock;
  }

  /** Every frame as host: effects, snapshots, looks and each remote player's save. */
  lanHostTick(this: Game, dt: number): void {
    if (!this.remoteLinks.size) {
      this.lanFx.length = 0;
      return;
    }
    const now = performance.now();
    for (const [h, l] of this.remoteLinks) {
      if (l.warp !== h.warp) {
        l.warp = h.warp;
        l.last = { x: h.body.x, z: h.body.z, at: now };
      }
    }
    if (this.lanFx.length) {
      const msg = { t: 'fx', fx: this.lanFx.splice(0) };
      for (const l of this.remoteLinks.values()) l.peer.sendFast(msg);
    }
    this.lanSnapT -= dt;
    if (this.lanSnapT <= 0 && this.session) {
      this.lanSnapT = 1 / SNAPSHOT_HZ;
      const snap = this.snapshot();
      for (const l of this.remoteLinks.values()) l.peer.sendFast(snap);
    }
    const key = this.rosterKey();
    if (key !== this.lanRosterKey) {
      this.lanRosterKey = key;
      this.sendRoster();
    }
    this.lanSaveT -= dt;
    if (this.lanSaveT <= 0) {
      this.lanSaveT = 2;
      for (const h of this.remoteLinks.keys()) this.sendYou(h);
    }
  }

  snapshot(this: Game): HostMsg {
    const r2 = (v: number) => Math.round(v * 100) / 100;
    const f = this.fight;
    const bw = f ? this.combat.find(f.wildId) : null;
    const d = this.duel;
    return {
      t: 'quadro',
      c: this.p1.requireSession().clock,
      p: this.mode !== 'playing',
      h: this.players.map((h) => {
        const p = h.body;
        const hs = h.requireSession();
        const m = hs.monster;
        return {
          i: h.index,
          x: r2(p.x),
          y: r2(p.y),
          z: r2(p.z),
          f: r2(p.facing),
          cy: r2(h.rig.yaw),
          s: r2(p.speed),
          g: p.grounded,
          w: p.inWater,
          dn: r2(h.downState.down),
          rv: r2(h.downState.revive),
          hp: Math.round(m.hp),
          mhp: m.maxHp,
          en: Math.round(hs.energy),
          men: maxEnergyFor(effectiveStats(hs)),
          warp: h.warp,
        };
      }),
      w: this.combat.wilds.map((w) => ({
        id: w.id,
        sp: w.species,
        lv: w.level,
        x: r2(w.x),
        z: r2(w.z),
        f: r2(w.facing),
        m: w.mode,
        hp: Math.round(w.hp),
        mhp: w.maxHp,
        el: w.elite,
        b: w.boss,
        dt: r2(w.deadT),
      })),
      b:
        f && bw
          ? {
              id: f.boss,
              level: bw.level,
              hp: Math.round(bw.hp),
              mhp: bw.maxHp,
              phase: f.phase,
              immune: bw.invulnT > 0,
              tel: f.telegraphs.map((t) => ({
                id: t.id,
                attack: t.attack,
                kind: t.kind,
                x: r2(t.x),
                z: r2(t.z),
                r: t.r,
                dx: r2(t.dx),
                dz: r2(t.dz),
                len: t.len,
                t: r2(t.t),
                total: t.total,
              })),
              haz: f.hazards.map((z) => ({ id: z.id, kind: z.kind, x: r2(z.x), z: r2(z.z), r: z.r, ttl: r2(z.ttl) })),
            }
          : null,
      d: d ? { players: [...d.players], hp: [...d.hp], max: [...d.max], countdown: d.countdown } : null,
    };
  }

  /** The remote player's save as the host keeps it; their device writes it to their slot. */
  sendYou(this: Game, h: Hero): void {
    const link = this.remoteLinks.get(h);
    const s = h.session;
    if (!link || !s) return;
    const p = h.body;
    link.peer.send({ t: 'voce', save: JSON.stringify(makeSave(s, { x: p.x, z: p.z, facing: p.facing }, Date.now())) });
  }

  rosterKey(this: Game): string {
    return JSON.stringify(
      this.players.map((h) => {
        const m = h.monster!;
        return [h.index, m.name, m.level, m.merges, m.speciesId, m.base, m.palette, m.parts];
      }),
    );
  }

  /** What every player looks like: only the monster travels (wrapped in a fresh session), never a bag or a wallet. */
  sendRoster(this: Game): void {
    const msg = { t: 'elenco', h: this.players.map((h) => ({ i: h.index, look: JSON.stringify(createSession(structuredClone(h.monster!))) })) };
    for (const l of this.remoteLinks.values()) l.peer.send(msg);
  }

  dropRemote(this: Game, peer: LanPeer): void {
    if (this.lanInvite === peer) this.lanInvite = null;
    const entry = [...this.remoteLinks].find(([, l]) => l.peer === peer);
    if (entry) this.remoteLinks.delete(entry[0]);
    peer.onClose = () => undefined;
    peer.close();
    if (!entry) return;
    const [h] = entry;
    this.leaveGuest(h.index, true);
    h.remote = false;
    this.lanRosterKey = '';
    this.toast(tr('jogo.rede.dropRemote.saiu_sala', { tag: h.tag }), 'info', 'todos');
  }

  /** Host leaves: every remote player gets their save and a goodbye. */
  closeRemotes(this: Game, reason: string): void {
    for (const [h, l] of [...this.remoteLinks]) {
      this.sendYou(h);
      l.peer.send({ t: 'fim', motivo: reason });
      l.peer.onClose = () => undefined;
      const peer = l.peer;
      window.setTimeout(() => peer.close(), 400);
      this.remoteLinks.delete(h);
      this.leaveGuest(h.index, true);
      h.remote = false;
    }
    this.lanInvite?.close();
    this.lanInvite = null;
    this.lanRosterKey = '';
  }

  /** Title › Entrar numa sala (or a join link): a saved monster goes into someone's room. */
  openLanJoin(this: Game, prefill = ''): void {
    if (this.mode !== 'title') return;
    this.title.hide();
    this.lanScreen.openJoin(
      {
        slots: () =>
          listSlots(this.store)
            .filter((x) => x.slot !== 'sandbox' && x.summary)
            .map((x) => ({ slot: x.slot as 1 | 2 | 3, label: tr('jogo.rede.openLanJoin.nv', { nome: x.summary!.name, level: x.summary!.level }) })),
        answer: async (slot, code) => {
          if (typeof RTCPeerConnection === 'undefined') return tr('jogo.rede.openLanJoin.este_navegador_nao_faz');
          if (!unpackSignal(code)) return tr('jogo.rede.openLanJoin.esse_codigo_sala_nao');
          this.leaveRoom(false);
          const peer = new LanPeer();
          const net: NetClient = {
            peer,
            slot,
            index: 0,
            joined: false,
            warp: -1,
            sendT: 0,
            paused: false,
            others: new Map(),
            looks: new Map(),
            boss: null,
            music: '',
            lookKey: '',
          };
          this.net = net;
          peer.onMessage = (raw) => this.onHostMessage(net, raw);
          peer.onOpen = () => {
            const text = this.store.get(slotKey(slot));
            if (text) peer.send({ t: 'ola', v: NET_VERSION, save: text });
            this.lanScreen.setStatus(tr('jogo.rede.openLanJoin.conectado_entrando_mundo'));
          };
          peer.onClose = () => this.onHostGone(net, tr('jogo.rede.openLanJoin.conexao_sala_caiu'));
          try {
            return { code: await peer.answer(code) };
          } catch (e) {
            this.leaveRoom(false);
            return e instanceof Error ? e.message : tr('jogo.rede.openLanJoin.nao_deu_ler_convite');
          }
        },
        cancel: () => {
          this.leaveRoom(false);
          this.lanScreen.hide();
          this.refreshTitle();
          this.title.show();
        },
      },
      prefill,
    );
  }

  onHostMessage(this: Game, net: NetClient, raw: string): void {
    if (this.net !== net) return;
    const m = readHostMsg(raw);
    if (!m) return;
    switch (m.t) {
      case 'bemvindo':
        if (!net.joined) this.enterRoom(net, m.i);
        break;
      case 'fim':
        this.onHostGone(net, m.motivo || tr('jogo.rede.onHostMessage.sala_fechou'));
        break;
      case 'quadro':
        if (net.joined) this.applySnapshot(net, m);
        break;
      case 'elenco':
        net.looks.clear();
        for (const x of m.h) net.looks.set(x.i, x.look);
        if (net.joined) this.applyLooks(net);
        break;
      case 'voce':
        if (net.joined) this.applyMySave(net, m.save);
        break;
      case 'aviso':
        if (net.joined) this.toast(m.text, m.kind);
        break;
      case 'fx':
        if (net.joined) for (const f of m.fx) this.combat.applyFx(f);
        break;
    }
  }

  lookKey(this: Game, m: MonsterState): string {
    return JSON.stringify([m.speciesId, m.base, m.palette, m.parts, m.merges]);
  }

  enterRoom(this: Game, net: NetClient, index: number): void {
    const raw = this.store.get(slotKey(net.slot));
    const data = parseSave(raw);
    if (!raw || !data) {
      this.onHostGone(net, tr('jogo.rede.enterRoom.save_desse_monstro_sumiu'));
      return;
    }
    // A copy of the save as it was before the room, just in case.
    this.store.set(`${slotKey(net.slot)}.antes-da-sala`, raw);
    net.index = index;
    net.joined = true;
    this.count('rede');
    this.storeProfile();
    this.lanScreen.hide();
    this.audio.unlock();
    const h = this.p1;
    h.session = data.session;
    h.slot = net.slot;
    const m = data.session.monster;
    h.model.setGenome(this.heroGenome(h, m));
    net.lookKey = this.lookKey(m);
    h.model.root.visible = true;
    h.body.applyBase(baseMods(m.base));
    h.body.placeAt(SPAWN.x, SPAWN.z, this.world);
    this.enterWorld(m.seed);
    // The host's world: its wilds and its boss are drawn here, nothing spawns.
    this.combat.clear();
    this.pause.setRemote(true);
    this.toast(tr('jogo.rede.enterRoom.sala_como_j_mundo', { valor: index + 1 }), 'good');
  }

  applySnapshot(this: Game, net: NetClient, m: Extract<HostMsg, { t: 'quadro' }>): void {
    const me = this.p1;
    const s = me.session;
    if (!s) return;
    s.clock = m.c;
    if (m.p !== net.paused) {
      net.paused = m.p;
      this.toast(m.p ? tr('jogo.rede.applySnapshot.quem_hospeda_pausou_jogo') : tr('jogo.rede.applySnapshot.jogo_voltou'), 'info');
    }
    const seen = new Set<number>();
    for (const hd of m.h) {
      if (hd.i === net.index) {
        s.monster.hp = Math.min(hd.hp, s.monster.maxHp);
        s.energy = hd.en;
        me.downState.down = hd.dn;
        me.downState.revive = hd.rv;
        if (hd.warp !== net.warp) {
          net.warp = hd.warp;
          me.body.placeAt(hd.x, hd.z, this.world, hd.f);
          me.rig.snapBehind(hd.f);
        }
        continue;
      }
      seen.add(hd.i);
      let o = net.others.get(hd.i);
      if (!o) {
        const hero = new Hero(hd.i);
        hero.body.placeAt(hd.x, hd.z, this.world, hd.f);
        this.gfx.scene.add(hero.model.root);
        o = { hero, to: hd, lookKey: '' };
        net.others.set(hd.i, o);
        this.applyLooks(net);
      }
      o.to = hd;
      o.hero.downState.down = hd.dn;
    }
    for (const [i, o] of net.others) {
      if (seen.has(i)) continue;
      this.gfx.scene.remove(o.hero.model.root);
      this.overlay.remove(`hero-${i}`);
      net.others.delete(i);
    }
    this.combat.netSync(m.w);
    net.boss = m.b;
  }

  /** Partners' monsters: each look is checked like a save before it shapes a model. */
  applyLooks(this: Game, net: NetClient): void {
    for (const [i, o] of net.others) {
      const look = net.looks.get(i);
      if (!look || look === o.lookKey) continue;
      let session: Session | null = null;
      try {
        session = sanitizeSession(JSON.parse(look));
      } catch {
        session = null;
      }
      if (!session) continue;
      o.lookKey = look;
      const m = session.monster;
      o.hero.model.setGenome(this.heroGenome(o.hero, m));
      o.hero.stageScale = STAGE_SCALE[bodyStage(m) - 1] ?? 1;
      o.hero.model.root.scale.setScalar(o.hero.stageScale);
      o.hero.model.root.visible = true;
      this.overlay.set(`hero-${i}`, el('div', { class: `hero-tag hero-${i}` }, `J${i + 1} · ${m.name}`), 60);
    }
  }

  /** Our save as the host keeps it: shown in the HUD and written to our slot. */
  applyMySave(this: Game, net: NetClient, text: string): void {
    const data = parseSave(text);
    const h = this.p1;
    if (!data || !h.session) return;
    data.session.clock = h.session.clock;
    h.session = data.session;
    const m = data.session.monster;
    const key = this.lookKey(m);
    if (key !== net.lookKey) {
      net.lookKey = key;
      h.model.setGenome(this.heroGenome(h, m));
      this.applyStageScale(h);
      h.body.applyBase(baseMods(m.base));
    }
    this.refreshSpells(h);
    const p = h.body;
    writeSave(this.store, makeSave(data.session, { x: p.x, z: p.z, facing: p.facing }, Date.now()), net.slot);
  }

  /** On a remote device the buttons go to the host (the dodge also moves us here, right away). */
  netAction(this: Game, action: string): void {
    const net = this.net!;
    const h = this.p1;
    if (GUEST_ACTIONS.has(action) || action === 'interagir') {
      if (isDown(h.downState)) return;
      if (action === 'esquivar') this.dodge(h);
      net.peer.send({ t: 'acao', a: action });
      return;
    }
    if (action === 'pausar') return;
    this.toast(tr('jogo.rede.netAction.sala_outra_pessoa_menus'), 'info');
  }

  /** Every frame on a remote device: send where we are, glide the others, follow the host's sky. */
  netClientTick(this: Game, dt: number): void {
    const net = this.net!;
    const h = this.p1;
    const p = h.body;
    net.sendT -= dt;
    if (net.sendT <= 0 && h.session) {
      net.sendT = 1 / INPUT_HZ;
      net.peer.sendFast({ t: 'pos', k: net.warp, x: p.x, y: p.y, z: p.z, f: p.facing, cy: h.rig.yaw, s: p.speed, g: p.grounded, w: p.inWater });
    }
    const k = Math.min(1, dt * 12);
    for (const o of net.others.values()) {
      const t = o.to;
      const b = o.hero.body;
      if (Math.hypot(t.x - b.x, t.z - b.z) > 15) b.placeAt(t.x, t.z, this.world, t.f);
      else {
        b.x += (t.x - b.x) * k;
        b.y += (t.y - b.y) * k;
        b.z += (t.z - b.z) * k;
        b.facing += wrapAngle(t.f - b.facing) * k;
      }
      b.vx = Math.sin(t.f) * t.s;
      b.vz = Math.cos(t.f) * t.s;
      b.grounded = t.g;
      b.inWater = t.w;
    }
    this.combat.netTick(dt);
    const s = h.session;
    if (s) {
      this.weather = this.weatherHere(p.x, p.z, s.clock);
      this.weatherFx.set(this.weather);
    }
  }

  /** The host's boss: its bar, its ground marks and its music. */
  updateNetBoss(this: Game, net: NetClient, dt: number): void {
    const b = net.boss;
    const fight = b ? ({ telegraphs: b.tel, hazards: b.haz } as unknown as BossFight) : null;
    this.bossFx.update(fight, (x, z) => this.world.heightAt(x, z), dt);
    const def = b ? BOSSES[b.id] : null;
    const music = b && def ? `${b.id}:${b.phase}` : '';
    if (music !== net.music) {
      net.music = music;
      this.audio.setBattle(b && def ? def.music : null, b?.phase ?? 0);
    }
    if (!b || !def || this.mode === 'title') {
      this.bossBar.show(null);
      return;
    }
    this.bossBar.show(
      {
        name: def.name,
        title: def.title,
        level: b.level,
        hp: b.hp,
        maxHp: b.mhp,
        marks: def.phases.slice(1).map((ph) => ph.at),
        phase: b.phase,
        phaseName: def.phases[b.phase]?.name ?? '',
        immune: b.immune,
      },
      dt,
    );
  }

  leaveRoom(this: Game, sendBye: boolean): void {
    const net = this.net;
    if (!net) return;
    this.net = null;
    if (sendBye) net.peer.send({ t: 'tchau' });
    net.peer.onClose = () => undefined;
    const peer = net.peer;
    if (sendBye) window.setTimeout(() => peer.close(), 300);
    else peer.close();
    for (const o of net.others.values()) {
      this.gfx.scene.remove(o.hero.model.root);
      this.overlay.remove(`hero-${o.hero.index}`);
    }
    net.others.clear();
    if (net.joined) {
      this.combat.clear();
      this.bossBar.show(null);
      this.bossFx.update(null, (x, z) => this.world.heightAt(x, z), 0);
      this.audio.setBattle(null);
      this.pause.setRemote(false);
    }
  }

  onHostGone(this: Game, net: NetClient, reason: string): void {
    if (this.net !== net) return;
    const joined = net.joined;
    this.leaveRoom(false);
    if (joined) {
      this.toTitle();
      this.toast(reason, 'warn');
    } else this.lanScreen.setStatus(reason);
  }
}
