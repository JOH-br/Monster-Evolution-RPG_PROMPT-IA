/**
 * LAN play (phase 14, compacted in phase 33): the WebRTC handshake travels as a short code that players
 * copy and paste (or scan as a QR). Only what a data channel needs is kept from the SDP: ICE user and
 * password, the DTLS fingerprint, the setup role and the host candidates. No server is involved, and the
 * code holds no names: only network details the two browsers need to find each other on the same network.
 *
 * Formato 2 (atual): um pacote binário com byte de versão (2), flags, ICE em 6 bits por caractere, a
 * impressão digital crua (32 bytes), os candidatos (IPv4 em 4 bytes; UUID.local do mDNS em 16 bytes; outro
 * nome em texto), um CRC-8 no fim para pegar erro de digitação, e base32 (RFC 4648) em maiúsculas sem
 * preenchimento. Só letras maiúsculas e dígitos: o QR do código de resposta usa o modo alfanumérico.
 * Formato 1 (antigo, "MER1~o~…"): continua sendo lido, para quem ainda tem um código antigo.
 *
 * Descoberta automática na rede (fase 33b) não cabe no navegador: ver docs/conexao.md.
 */

export const SIGNAL_PREFIX = 'MER1';
/** Primeiro byte do formato binário. Versões novas mudam este número; o leitor recusa o que não conhece. */
export const SIGNAL_VERSION = 2;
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
const SETUP_LIST: readonly SetupRole[] = ['actpass', 'active', 'passive'];
const KIND_LIST: readonly SignalKind[] = ['oferta', 'resposta'];
/** Alphabet of ICE credentials: 64 symbols, so each one fits in 6 bits. */
const ICE_ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
/** RFC 4648 base32: letters and digits only, so it fits the QR alphanumeric mode and needs no escaping. */
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
/** Chrome and others hide the LAN address behind a random UUID name; it is stored as its 16 bytes. */
const UUID_NAME = /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/;
/** Candidate address tags in the binary format (2 bits). */
const ADDR_IPV4 = 0;
const ADDR_UUID_LOCAL = 1;
const ADDR_NAME = 2;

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

// ---------- Formato 2: bits, CRC e base32 ----------

/** Escreve campos de bits, do mais significativo para o menos (sem preenchimento até o fim). */
class BitWriter {
  private readonly out: number[] = [];
  private acc = 0;
  private n = 0;
  put(value: number, width: number): void {
    for (let i = width - 1; i >= 0; i--) {
      this.acc = (this.acc << 1) | ((value >>> i) & 1);
      if (++this.n === 8) {
        this.out.push(this.acc);
        this.acc = 0;
        this.n = 0;
      }
    }
  }
  /** Os bytes escritos; o último, se incompleto, é completado com zeros. */
  bytes(): number[] {
    return this.n ? [...this.out, this.acc << (8 - this.n)] : [...this.out];
  }
}

/** Lê campos de bits. Qualquer leitura além do fim lança erro (o leitor devolve null). */
class BitReader {
  private pos = 0;
  constructor(private readonly bytes: readonly number[]) {}
  take(width: number): number {
    if (this.pos + width > this.bytes.length * 8) throw new RangeError('Código curto demais.');
    let v = 0;
    for (let i = 0; i < width; i++, this.pos++) v = v * 2 + ((this.bytes[this.pos >>> 3] >>> (7 - (this.pos & 7))) & 1);
    return v;
  }
  /** Tudo lido, e os bits de preenchimento do último byte são zero. */
  finished(): boolean {
    const used = Math.ceil(this.pos / 8);
    if (used !== this.bytes.length) return false;
    const pad = (8 - (this.pos % 8)) % 8;
    return pad === 0 || (this.bytes[used - 1] & ((1 << pad) - 1)) === 0;
  }
}

/** CRC-8 (polinômio 0x07): pega qualquer erro de um caractere ao digitar ou colar. */
export function crc8(bytes: readonly number[]): number {
  let crc = 0;
  for (const b of bytes) {
    crc ^= b;
    for (let k = 0; k < 8; k++) crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
  }
  return crc;
}

/** Bytes do formato 2: versão, flags, ICE, impressão digital, candidatos e CRC-8 no fim. */
export function encodeSignalBytes(s: Signal): number[] {
  if (!s.candidates.length || s.candidates.length > MAX_CANDIDATES) throw new Error('Candidatos demais ou nenhum.');
  if (!ICE_CHARS.test(s.ufrag) || !ICE_CHARS.test(s.pwd) || s.fingerprint.length !== 32) throw new Error('Sinal incompleto.');
  const w = new BitWriter();
  w.put(SIGNAL_VERSION, 8);
  // Flags: oferta ou resposta (1 bit), papel DTLS (2), número de candidatos (3), reserva (2, zero).
  w.put(KIND_LIST.indexOf(s.kind), 1);
  w.put(SETUP_LIST.indexOf(s.setup), 2);
  w.put(s.candidates.length, 3);
  w.put(0, 2);
  for (const text of [s.ufrag, s.pwd]) {
    w.put(text.length - 4, 8);
    for (const ch of text) w.put(ICE_ALPHA.indexOf(ch), 6);
  }
  for (const b of s.fingerprint) w.put(b, 8);
  for (const c of s.candidates) {
    const quad = IPV4.exec(c.address);
    const uuid = UUID_NAME.exec(c.address);
    if (quad && quad.slice(1).every((p) => String(Number(p)) === p && Number(p) <= 255)) {
      w.put(ADDR_IPV4, 2);
      for (const p of quad.slice(1)) w.put(Number(p), 8);
    } else if (uuid) {
      w.put(ADDR_UUID_LOCAL, 2);
      for (const hex of uuid.slice(1).join('').match(/../g)!) w.put(parseInt(hex, 16), 8);
    } else {
      if (!ADDRESS.test(c.address)) throw new Error('Endereço inválido.');
      w.put(ADDR_NAME, 2);
      w.put(c.address.length, 8);
      for (let i = 0; i < c.address.length; i++) w.put(c.address.charCodeAt(i), 7);
    }
    w.put(c.port, 16);
  }
  const body = w.bytes();
  return [...body, crc8(body)];
}

/** Lê os bytes do formato 2. Devolve null para versão desconhecida, CRC errado, sobra ou falta de bytes. */
export function decodeSignalBytes(bytes: readonly number[]): Signal | null {
  if (bytes.length < 2 || bytes.some((b) => !Number.isInteger(b) || b < 0 || b > 255)) return null;
  const body = bytes.slice(0, -1);
  if (crc8(body) !== bytes[bytes.length - 1]) return null;
  try {
    const r = new BitReader(body);
    if (r.take(8) !== SIGNAL_VERSION) return null;
    const kind = KIND_LIST[r.take(1)];
    const setup = SETUP_LIST[r.take(2)];
    const count = r.take(3);
    if (r.take(2) !== 0 || !setup || count < 1 || count > MAX_CANDIDATES) return null;
    const ice = (): string => {
      let text = '';
      for (let n = r.take(8) + 4; n > 0; n--) text += ICE_ALPHA[r.take(6)];
      if (!ICE_CHARS.test(text)) throw new RangeError('ICE inválido.');
      return text;
    };
    const ufrag = ice();
    const pwd = ice();
    const fingerprint = Array.from({ length: 32 }, () => r.take(8));
    const candidates: Candidate[] = [];
    for (let i = 0; i < count; i++) {
      const tag = r.take(2);
      let address: string;
      if (tag === ADDR_IPV4) address = Array.from({ length: 4 }, () => String(r.take(8))).join('.');
      else if (tag === ADDR_UUID_LOCAL) {
        const hex = Array.from({ length: 16 }, () => r.take(8).toString(16).padStart(2, '0')).join('');
        address = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}.local`;
      } else if (tag === ADDR_NAME) {
        address = '';
        for (let n = r.take(8); n > 0; n--) address += String.fromCharCode(r.take(7));
        if (!ADDRESS.test(address)) return null;
      } else return null;
      const port = r.take(16);
      if (port < 1) return null;
      candidates.push({ address, port });
    }
    if (!r.finished()) return null;
    return { kind, ufrag, pwd, fingerprint, setup, candidates };
  } catch {
    return null;
  }
}

/** base32 (RFC 4648) sem preenchimento, em maiúsculas. */
export function toBase32(bytes: readonly number[]): string {
  let out = '';
  let acc = 0;
  let bits = 0;
  for (const b of bytes) {
    acc = ((acc << 8) | b) & 0xffff;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += BASE32[(acc >>> bits) & 31];
    }
  }
  if (bits) out += BASE32[(acc << (5 - bits)) & 31];
  return out;
}

/** Inverso de toBase32 (aceita minúsculas). Null para caractere fora do alfabeto ou bits de sobra. */
export function fromBase32(text: string): number[] | null {
  const out: number[] = [];
  let acc = 0;
  let bits = 0;
  for (const ch of text.toUpperCase()) {
    const v = BASE32.indexOf(ch);
    if (v < 0) return null;
    acc = ((acc << 5) | v) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >>> bits) & 255);
    }
  }
  // Sobram menos de 5 bits de preenchimento, e eles são zero.
  if (bits >= 5 || (acc & ((1 << bits) - 1)) !== 0) return null;
  return out;
}

// ---------- Formato 1 (antigo, MER1) ----------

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

/** Formato 1: "MER1~o~ufrag~pwd~fingerprint~x~addr_port,addr_port". Mantido para ler e para comparar. */
export function packSignalV1(s: Signal): string {
  const cands = s.candidates.map((c) => `${c.address}_${c.port}`).join(',');
  return [SIGNAL_PREFIX, KIND_CODE[s.kind], s.ufrag, s.pwd, toB64url(s.fingerprint), SETUP_CODE[s.setup], cands].join('~');
}

/** Formato 2 como texto: o que o jogador copia, cola ou usa no QR da resposta. */
export function packSignal(s: Signal): string {
  return toBase32(encodeSignalBytes(s));
}

function unpackSignalV1(text: string): Signal | null {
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

/**
 * Reads a code typed, pasted or scanned by a person (formato 2 ou 1). Accepts the whole join link too
 * (…#sala=CODE) and stray spaces or line breaks. Returns null for anything malformed.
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
  if (text.startsWith(`${SIGNAL_PREFIX}~`)) return unpackSignalV1(text);
  const bytes = fromBase32(text);
  return bytes ? decodeSignalBytes(bytes) : null;
}

/** The link a phone camera opens straight into the join screen. */
export function joinLink(base: string, code: string): string {
  return `${base.split('#')[0]}#sala=${code}`;
}
