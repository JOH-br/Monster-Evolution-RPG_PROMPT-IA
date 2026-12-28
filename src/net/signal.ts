/**
 * LAN play (phase 14): the WebRTC handshake travels as a short text code that players copy and paste
 * (or scan as a QR). Only what a data channel needs is kept from the SDP: ICE user and password, the
 * DTLS fingerprint, the setup role and the host candidates. No server is involved, and the code holds
 * no names: only network details the two browsers need to find each other on the same network.
 */

export const SIGNAL_PREFIX = 'MER1';
/** Same network only: a few host candidates are enough. */
export const MAX_CANDIDATES = 4;

export type SignalKind = 'oferta' | 'resposta';
export type SetupRole = 'actpass' | 'active' | 'passive';

export interface Candidate {
  address: string;
  port: number;
}

export interface Signal {
  kind: SignalKind;
  ufrag: string;
  pwd: string;
  /** SHA-256 fingerprint, 32 bytes. */
  fingerprint: number[];
  setup: SetupRole;
  candidates: Candidate[];
}

const ICE_CHARS = /^[A-Za-z0-9+/]{4,256}$/;
const ADDRESS = /^[A-Za-z0-9.:-]{1,80}$/;
const SETUP_CODE: Record<SetupRole, string> = { actpass: 'x', active: 'a', passive: 'p' };
const KIND_CODE: Record<SignalKind, string> = { oferta: 'o', resposta: 'r' };

/** Reads the parts of an SDP a data channel needs. Throws when one is missing. */
export function extractSignal(sdp: string, kind: SignalKind): Signal {
  const lines = sdp.split(/\r?\n/);
  const attr = (name: string) =>
    lines
      .find((l) => l.startsWith(`a=${name}:`))
      ?.slice(name.length + 3)
      .trim() ?? '';
  const ufrag = attr('ice-ufrag');
  const pwd = attr('ice-pwd');
  const fp = attr('fingerprint');
  const setup = attr('setup') as SetupRole;
  if (!ICE_CHARS.test(ufrag) || !ICE_CHARS.test(pwd)) throw new Error('SDP sem usuário ou senha ICE.');
  const m = /^sha-256\s+([0-9A-Fa-f:]+)$/.exec(fp);
  if (!m) throw new Error('SDP sem impressão digital SHA-256.');
  const fingerprint = m[1].split(':').map((h) => parseInt(h, 16));
  if (fingerprint.length !== 32 || fingerprint.some((b) => !(b >= 0 && b <= 255))) throw new Error('Impressão digital inválida.');
  if (!(setup in SETUP_CODE)) throw new Error('SDP sem papel DTLS.');
  const candidates: Candidate[] = [];
  for (const l of lines) {
    // a=candidate:<foundation> <component> <transport> <priority> <address> <port> typ <type> ...
    const c = /^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ host/i.exec(l.trim());
    if (!c || !ADDRESS.test(c[1])) continue;
    const port = Number(c[2]);
    if (port < 1 || port > 65535 || candidates.some((x) => x.address === c[1] && x.port === port)) continue;
    candidates.push({ address: c[1], port });
    if (candidates.length >= MAX_CANDIDATES) break;
  }
  return { kind, ufrag, pwd, fingerprint, setup, candidates };
}

/** Builds a minimal data-channel SDP from a signal (the other side's description). */
export function buildSdp(s: Signal): string {
  const hex = s.fingerprint.map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(':');
  const cands = s.candidates.map((c, i) => `a=candidate:${i + 1} 1 udp ${2122260223 - i} ${c.address} ${c.port} typ host generation 0`);
  return [
    'v=0',
    'o=- 1 2 IN IP4 127.0.0.1',
    's=-',
    't=0 0',
    'a=group:BUNDLE 0',
    'a=msid-semantic: WMS',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    ...cands,
    'a=end-of-candidates',
    `a=ice-ufrag:${s.ufrag}`,
    `a=ice-pwd:${s.pwd}`,
    `a=fingerprint:sha-256 ${hex}`,
    `a=setup:${s.setup}`,
    'a=mid:0',
    'a=sctp-port:5000',
    'a=max-message-size:262144',
    '',
  ].join('\r\n');
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** base64url without padding (no btoa: also runs in Node tests). */
export function toB64url(bytes: readonly number[]): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const chars = i + 2 < bytes.length ? 4 : i + 1 < bytes.length ? 3 : 2;
    for (let k = 0; k < chars; k++) out += B64[(n >> (18 - 6 * k)) & 63];
  }
  return out;
}

export function fromB64url(text: string): number[] | null {
  const out: number[] = [];
  let acc = 0;
  let bits = 0;
  for (const ch of text) {
    const v = B64.indexOf(ch);
    if (v < 0) return null;
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 255);
    }
  }
  return out;
}

/** "MER1~o~ufrag~pwd~fingerprint~x~addr_port,addr_port". Fits a QR and a chat message. */
export function packSignal(s: Signal): string {
  const cands = s.candidates.map((c) => `${c.address}_${c.port}`).join(',');
  return [SIGNAL_PREFIX, KIND_CODE[s.kind], s.ufrag, s.pwd, toB64url(s.fingerprint), SETUP_CODE[s.setup], cands].join('~');
}

/**
 * Reads a code typed, pasted or scanned by a person. Accepts the whole join link too (…#sala=CODE)
 * and stray spaces or line breaks. Returns null for anything malformed.
 */
export function unpackSignal(raw: string): Signal | null {
  if (typeof raw !== 'string' || raw.length > 2000) return null;
  let text = raw.replace(/\s+/g, '');
  const hash = text.indexOf('#sala=');
  if (hash >= 0) text = text.slice(hash + 6);
  try {
    text = decodeURIComponent(text);
  } catch {
    return null;
  }
  const parts = text.split('~');
  if (parts.length !== 7 || parts[0] !== SIGNAL_PREFIX) return null;
  const kind = (Object.keys(KIND_CODE) as SignalKind[]).find((k) => KIND_CODE[k] === parts[1]);
  const setup = (Object.keys(SETUP_CODE) as SetupRole[]).find((k) => SETUP_CODE[k] === parts[5]);
  const fingerprint = fromB64url(parts[4]);
  if (!kind || !setup || !fingerprint || fingerprint.length !== 32) return null;
  if (!ICE_CHARS.test(parts[2]) || !ICE_CHARS.test(parts[3])) return null;
  const candidates: Candidate[] = [];
  for (const c of parts[6] ? parts[6].split(',') : []) {
    const cut = c.lastIndexOf('_');
    const address = c.slice(0, cut);
    const port = Number(c.slice(cut + 1));
    if (cut <= 0 || !ADDRESS.test(address) || !Number.isInteger(port) || port < 1 || port > 65535) return null;
    candidates.push({ address, port });
  }
  if (!candidates.length || candidates.length > MAX_CANDIDATES) return null;
  return { kind, ufrag: parts[2], pwd: parts[3], fingerprint, setup, candidates };
}

/** The link a phone camera opens straight into the join screen. */
export function joinLink(base: string, code: string): string {
  return `${base.split('#')[0]}#sala=${code}`;
}
