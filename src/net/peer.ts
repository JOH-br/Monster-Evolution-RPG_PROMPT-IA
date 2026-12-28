/**
 * One WebRTC link between the host and one remote player, on the same network. No STUN/TURN servers:
 * the browsers only try their local addresses, so nothing leaves the network. Two data channels are
 * pre-agreed (no extra round trip): a reliable one for joins, saves and notices, and a fast one that
 * may drop old snapshots and positions.
 */
import { buildSdp, extractSignal, packSignal, unpackSignal } from './signal';

/** Waiting for the local addresses never takes long on a LAN; stop at this point anyway. */
const GATHER_TIMEOUT_MS = 2500;

export type PeerState = 'novo' | 'conectando' | 'aberto' | 'fechado';

export class LanPeer {
  readonly pc: RTCPeerConnection;
  private readonly reliable: RTCDataChannel;
  private readonly fast: RTCDataChannel;
  state: PeerState = 'novo';
  onMessage: (raw: string) => void = () => undefined;
  onOpen: () => void = () => undefined;
  onClose: () => void = () => undefined;

  constructor() {
    this.pc = new RTCPeerConnection({ iceServers: [] });
    this.reliable = this.pc.createDataChannel('mer', { negotiated: true, id: 0 });
    this.fast = this.pc.createDataChannel('mer-rapido', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
    for (const ch of [this.reliable, this.fast]) {
      ch.onmessage = (e) => {
        if (typeof e.data === 'string') this.onMessage(e.data);
      };
    }
    this.reliable.onopen = () => {
      this.state = 'aberto';
      this.onOpen();
    };
    this.reliable.onclose = () => this.shut();
    this.pc.onconnectionstatechange = () => {
      const s = this.pc.connectionState;
      if (s === 'failed' || s === 'closed' || s === 'disconnected') this.shut();
    };
  }

  /** Host: the code to give to the player who joins. */
  async offer(): Promise<string> {
    this.state = 'conectando';
    await this.pc.setLocalDescription(await this.pc.createOffer());
    await this.gathered();
    return packSignal(extractSignal(this.pc.localDescription?.sdp ?? '', 'oferta'));
  }

  /** Remote player: reads the host's code and returns the answer code to send back. */
  async answer(code: string): Promise<string> {
    const sig = unpackSignal(code);
    if (!sig || sig.kind !== 'oferta') throw new Error('Esse não é um código de sala válido.');
    this.state = 'conectando';
    await this.pc.setRemoteDescription({ type: 'offer', sdp: buildSdp(sig) });
    await this.pc.setLocalDescription(await this.pc.createAnswer());
    await this.gathered();
    return packSignal(extractSignal(this.pc.localDescription?.sdp ?? '', 'resposta'));
  }

  /** Host: reads the answer code; the link opens a moment later. */
  async accept(code: string): Promise<void> {
    const sig = unpackSignal(code);
    if (!sig || sig.kind !== 'resposta') throw new Error('Esse não é um código de resposta válido.');
    await this.pc.setRemoteDescription({ type: 'answer', sdp: buildSdp(sig) });
  }

  get open(): boolean {
    return this.reliable.readyState === 'open';
  }

  /** Joins, saves and notices: must arrive, in order. */
  send(msg: object): void {
    if (this.open) this.reliable.send(JSON.stringify(msg));
  }

  /** Snapshots and positions: only the latest matters, a lost one is fine. Skipped while the link is busy. */
  sendFast(msg: object): void {
    if (this.fast.readyState === 'open' && this.fast.bufferedAmount < 64_000) this.fast.send(JSON.stringify(msg));
  }

  close(): void {
    try {
      this.reliable.close();
      this.fast.close();
      this.pc.close();
    } catch {
      // Already gone.
    }
    this.shut();
  }

  private shut(): void {
    if (this.state === 'fechado') return;
    this.state = 'fechado';
    this.onClose();
  }

  private gathered(): Promise<void> {
    if (this.pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        this.pc.removeEventListener('icegatheringstatechange', check);
        clearTimeout(timer);
        resolve();
      };
      const check = () => {
        if (this.pc.iceGatheringState === 'complete') done();
      };
      const timer = setTimeout(done, GATHER_TIMEOUT_MS);
      this.pc.addEventListener('icegatheringstatechange', check);
    });
  }
}
