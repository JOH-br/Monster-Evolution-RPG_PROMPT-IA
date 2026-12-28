import { describe, expect, it } from 'vitest';
import { alignmentPositions, dataCodewords, dataStream, encodeQr, formatBits, pickVersion, rsRemainder, totalCodewords, versionBits } from '../src/net/qr';
import {
  MAX_ACTIONS_PER_SECOND,
  MAX_MESSAGE,
  MAX_SAVE_TEXT,
  MAX_SPEED,
  plausibleMove,
  readClientMsg,
  readHostMsg,
  readPose,
  takeToken,
} from '../src/net/protocol';
import { buildSdp, extractSignal, fromB64url, joinLink, packSignal, toB64url, unpackSignal } from '../src/net/signal';

const FP = Array.from({ length: 32 }, (_, i) => (i * 37 + 11) & 255);
const FP_HEX = FP.map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(':');

const SAMPLE_SDP = [
  'v=0',
  'o=- 4611731400430051336 2 IN IP4 127.0.0.1',
  's=-',
  't=0 0',
  'a=group:BUNDLE 0',
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
  'c=IN IP4 0.0.0.0',
  'a=candidate:2999745851 1 udp 2122260223 5f3a2c1e-7d1b-4c2e-9a8f-0b1c2d3e4f50.local 54400 typ host generation 0 network-id 1',
  'a=candidate:2999745852 1 udp 2122194687 192.168.0.12 54401 typ host generation 0 network-id 2',
  'a=candidate:4233069003 1 tcp 1518280447 192.168.0.12 9 typ host tcptype active generation 0',
  'a=candidate:1 1 udp 1686052607 203.0.113.9 50000 typ srflx raddr 192.168.0.12 rport 54401',
  'a=ice-ufrag:Ab3/',
  'a=ice-pwd:Qw8+erty12345678901234567',
  'a=ice-options:trickle',
  `a=fingerprint:sha-256 ${FP_HEX}`,
  'a=setup:actpass',
  'a=mid:0',
  'a=sctp-port:5000',
  '',
].join('\r\n');

describe('LAN signal codes', () => {
  it('keeps only what a data channel needs (UDP host candidates)', () => {
    const s = extractSignal(SAMPLE_SDP, 'oferta');
    expect(s.ufrag).toBe('Ab3/');
    expect(s.pwd).toBe('Qw8+erty12345678901234567');
    expect(s.fingerprint).toEqual(FP);
    expect(s.setup).toBe('actpass');
    expect(s.candidates).toEqual([
      { address: '5f3a2c1e-7d1b-4c2e-9a8f-0b1c2d3e4f50.local', port: 54400 },
      { address: '192.168.0.12', port: 54401 },
    ]);
  });

  it('packs into a short code and back', () => {
    const s = extractSignal(SAMPLE_SDP, 'resposta');
    const code = packSignal(s);
    expect(code.startsWith('MER1~r~')).toBe(true);
    expect(code.length).toBeLessThan(200);
    expect(unpackSignal(code)).toEqual(s);
    // Pasted with line breaks, spaces, or as the join link (also URL-encoded).
    expect(unpackSignal(` ${code.slice(0, 20)}\n${code.slice(20)} `)).toEqual(s);
    expect(unpackSignal(joinLink('https://example.github.io/jogo/?x=1#old', code))).toEqual(s);
    expect(unpackSignal(`https://example.github.io/#sala=${encodeURIComponent(code)}`)).toEqual(s);
  });

  it('rebuilds an SDP the browser can read, with the same essentials', () => {
    const s = extractSignal(SAMPLE_SDP, 'oferta');
    const sdp = buildSdp(s);
    expect(sdp).toContain('m=application 9 UDP/DTLS/SCTP webrtc-datachannel');
    expect(sdp).toContain(`a=fingerprint:sha-256 ${FP_HEX}`);
    expect(sdp.endsWith('\r\n')).toBe(true);
    expect(extractSignal(sdp, 'oferta')).toEqual(s);
  });

  it('refuses malformed or hostile codes', () => {
    const good = packSignal(extractSignal(SAMPLE_SDP, 'oferta'));
    const parts = good.split('~');
    const swap = (i: number, v: string) => parts.map((p, k) => (k === i ? v : p)).join('~');
    for (const bad of [
      '',
      'oi',
      good.replace('MER1', 'MER9'),
      swap(1, 'z'),
      swap(2, 'a<b>'),
      swap(4, 'AAAA'),
      swap(5, 'q'),
      swap(6, ''),
      swap(6, 'evil<host>_1'),
      swap(6, 'h_0'),
      swap(6, 'h_70000'),
      swap(6, 'a_1,b_2,c_3,d_4,e_5'),
      'x'.repeat(5000),
      '#sala=%E0%A4%A',
    ]) {
      expect(unpackSignal(bad)).toBeNull();
    }
    expect(() => extractSignal('v=0\r\n', 'oferta')).toThrow();
  });

  it('base64url round-trips any length', () => {
    for (let n = 0; n < 40; n++) {
      const bytes = Array.from({ length: n }, (_, i) => (i * 97 + n) & 255);
      expect(fromB64url(toB64url(bytes))).toEqual(bytes);
    }
    expect(fromB64url('ab$')).toBeNull();
  });
});

describe('QR encoder', () => {
  it('codeword counts match the specification tables', () => {
    expect(totalCodewords(1)).toBe(26);
    expect(totalCodewords(2)).toBe(44);
    expect(totalCodewords(7)).toBe(196);
    expect(totalCodewords(40)).toBe(3706);
    expect(dataCodewords(1, 'M')).toBe(16);
    expect(dataCodewords(1, 'L')).toBe(19);
    expect(dataCodewords(5, 'M')).toBe(86);
    expect(dataCodewords(10, 'L')).toBe(274);
    expect(dataCodewords(40, 'L')).toBe(2956);
    expect(dataCodewords(40, 'M')).toBe(2334);
  });

  it('Reed-Solomon matches the published HELLO WORLD 1-M example', () => {
    const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
    expect(rsRemainder(data, 10)).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  });

  it('format and version words match the specification', () => {
    expect(formatBits('L', 0).toString(2).padStart(15, '0')).toBe('111011111000100');
    expect(formatBits('M', 0).toString(2).padStart(15, '0')).toBe('101010000010010');
    expect(formatBits('L', 7).toString(2).padStart(15, '0')).toBe('110100101110110');
    expect(formatBits('M', 5).toString(2).padStart(15, '0')).toBe('100000011001110');
    expect(versionBits(7).toString(2).padStart(18, '0')).toBe('000111110010010100');
    expect(versionBits(40).toString(2).padStart(18, '0')).toBe('101000110001101001');
  });

  it('alignment pattern centres', () => {
    expect(alignmentPositions(1)).toEqual([]);
    expect(alignmentPositions(2)).toEqual([6, 18]);
    expect(alignmentPositions(7)).toEqual([6, 22, 38]);
    expect(alignmentPositions(32)).toEqual([6, 34, 60, 86, 112, 138]);
    expect(alignmentPositions(40)).toEqual([6, 30, 58, 86, 114, 142, 170]);
  });

  it('data stream: byte mode header, terminator and alternating pad', () => {
    const s = dataStream([0x41], 1, 'M');
    expect(s.length).toBe(16);
    expect(s.slice(0, 3)).toEqual([0x40, 0x14, 0x10]);
    expect(s.slice(3, 7)).toEqual([0xec, 0x11, 0xec, 0x11]);
  });

  it('picks the smallest version and draws the fixed patterns', () => {
    expect(pickVersion(14, 'M')).toBe(1);
    expect(pickVersion(15, 'M')).toBe(2);
    expect(pickVersion(2331, 'M')).toBe(40);
    expect(pickVersion(2332, 'M')).toBeNull();
    expect(pickVersion(2400, 'M')).toBeNull();
    const code = encodeQr('MER1~o~test', 'M')!;
    expect(code.size).toBe(code.version * 4 + 17);
    const m = code.modules;
    const n = code.size;
    // Finder corners: dark ring, light ring, dark core.
    for (const [r, c] of [
      [0, 0],
      [0, n - 7],
      [n - 7, 0],
    ]) {
      expect(m[r][c] && m[r + 6][c + 6] && !m[r + 1][c + 1] && m[r + 3][c + 3]).toBe(true);
    }
    expect(m[n - 8][8]).toBe(true);
    for (let i = 8; i < n - 8; i++) expect(m[6][i]).toBe(i % 2 === 0);
    expect(encodeQr('x'.repeat(3000), 'M')).toBeNull();
  });

  it('a typical join link fits a phone-friendly QR', () => {
    const code = packSignal(extractSignal(SAMPLE_SDP, 'oferta'));
    const qr = encodeQr(joinLink('https://example.github.io/monster-evolution/', code), 'M')!;
    expect(qr.version).toBeLessThanOrEqual(13);
  });
});

describe('LAN messages', () => {
  const wire = (v: unknown) => JSON.stringify(v);

  it('reads what a remote player sends, and nothing else', () => {
    expect(readClientMsg(wire({ t: 'pos', k: 3, x: 1, y: 2, z: 3, f: 0.5, cy: 1, s: 4, g: true, w: false }))).toEqual({
      t: 'pos',
      k: 3,
      x: 1,
      y: 2,
      z: 3,
      f: 0.5,
      cy: 1,
      s: 4,
      g: true,
      w: false,
    });
    expect(readClientMsg(wire({ t: 'acao', a: 'atacar' }))).toEqual({ t: 'acao', a: 'atacar' });
    expect(readClientMsg(wire({ t: 'ola', v: 1, save: '{}' }))).toEqual({ t: 'ola', v: 1, save: '{}' });
    for (const bad of [
      'not json',
      wire([1, 2]),
      wire({ t: 'hack' }),
      wire({ t: 'acao', a: '<script>' }),
      wire({ t: 'acao', a: 'x'.repeat(30) }),
      wire({ t: 'ola', v: 1, save: 'x'.repeat(MAX_SAVE_TEXT + 1) }),
      'x'.repeat(MAX_MESSAGE + 1),
      42,
    ]) {
      expect(readClientMsg(bad)).toBeNull();
    }
  });

  it('clamps positions: NaN, huge numbers and strings become safe values', () => {
    const m = readClientMsg(wire({ t: 'pos', x: 1e9, y: 'a', z: -1e9, f: null, s: 999, g: 'yes', w: 1 }));
    expect(m).toEqual({ t: 'pos', k: 0, x: 260, y: 0, z: -260, f: 0, cy: 0, s: MAX_SPEED, g: false, w: false });
    expect(readPose({ x: Number.NaN, y: Infinity })).toMatchObject({ x: 0, y: 0 });
  });

  it('reads a snapshot and drops unknown species, modes and affixes', () => {
    const m = readHostMsg(
      wire({
        t: 'quadro',
        c: 100,
        p: false,
        h: [{ i: 1, x: 2, y: 3, z: 4, f: 0, s: 1, g: true, w: false, dn: 0, rv: 0, hp: 500, mhp: 50, en: 10, men: 20, warp: 2 }, 'junk'],
        w: [
          { id: 7, sp: 'rasteiro', lv: 3, x: 1, z: 1, f: 0, m: 'vagar', hp: 5, mhp: 30, el: ['veloz', 'hack', 'veloz'], b: null, dt: 0 },
          { id: 8, sp: 'dragao', lv: 3, x: 1, z: 1, f: 0, m: 'vagar', hp: 5, mhp: 30 },
          { id: 9, sp: 'guardiaoVale', lv: 9, x: 1, z: 1, f: 0, m: 'dancar', hp: 5, mhp: 30 },
        ],
        b: {
          id: 'guardiaoVale',
          level: 9,
          hp: 10,
          mhp: 100,
          phase: 1,
          immune: true,
          tel: [{ id: 1, attack: 'pisao', kind: 'circle', x: 0, z: 0, r: 6, t: 1, total: 2 }, { attack: 'laser' }],
          haz: [{ kind: 'lava', x: 1, z: 2, r: 3, ttl: 4 }],
        },
        d: { players: [0], hp: [1], max: [1] },
      }),
    );
    expect(m?.t).toBe('quadro');
    if (m?.t !== 'quadro') return;
    expect(m.h).toHaveLength(1);
    expect(m.h[0].hp).toBe(50);
    expect(m.w.map((w) => w.id)).toEqual([7]);
    expect(m.w[0].el).toEqual(['veloz']);
    expect(m.b?.tel).toHaveLength(1);
    expect(m.b?.haz[0].kind).toBe('lava');
    expect(m.d).toBeNull();
  });

  it('host notices and effects are capped and typed', () => {
    expect(readHostMsg(wire({ t: 'aviso', text: 'Oi', kind: 'evil' }))).toEqual({ t: 'aviso', text: 'Oi', kind: 'info' });
    const fx = readHostMsg(
      wire({
        t: 'fx',
        fx: [
          { k: 'float', text: '12 !', cls: 'float-crit', x: 1, y: 2, z: 3 },
          { k: 'shot', x: 0 },
          { k: 'boom', c: 1 },
          { k: 'shot', c: 1e9, x: 0, y: 1, z: 0, yaw: 0, sp: 999 },
        ],
      }),
    );
    expect(fx).toEqual({
      t: 'fx',
      fx: [
        { k: 'float', text: '12 !', cls: 'float-crit', x: 1, y: 2, z: 3 },
        { k: 'shot', c: 0xffffff, x: 0, y: 1, z: 0, yaw: 0, sp: 80, rg: 20 },
      ],
    });
    expect(readHostMsg(wire({ t: 'bemvindo', i: 9 }))).toEqual({ t: 'bemvindo', i: 3 });
    expect(readHostMsg(wire({ t: 'voce', save: 5 }))).toBeNull();
  });

  it('refuses teleports, allows lag', () => {
    expect(plausibleMove({ x: 0, z: 0 }, { x: 1, z: 0 }, 0.05)).toBe(true);
    expect(plausibleMove({ x: 0, z: 0 }, { x: 20, z: 0 }, 0.05)).toBe(false);
    expect(plausibleMove({ x: 0, z: 0 }, { x: 20, z: 0 }, 1)).toBe(true);
    expect(plausibleMove({ x: 0, z: 0 }, { x: 200, z: 0 }, 30)).toBe(false);
  });

  it('rate-limits button presses', () => {
    const bucket = { tokens: MAX_ACTIONS_PER_SECOND, at: 0 };
    let passed = 0;
    for (let i = 0; i < 100; i++) if (takeToken(bucket, 0)) passed++;
    expect(passed).toBe(MAX_ACTIONS_PER_SECOND);
    expect(takeToken(bucket, 500)).toBe(true);
  });
});
