import { describe, expect, it } from 'vitest';
import { encodeQr } from '../src/net/qr';
import { decodeQrRgba, qrToRgba, type RgbaImage } from '../src/net/qrScan';
import { joinLink, packSignal, packSignalV1, unpackSignal, type Signal } from '../src/net/signal';

const FP = Array.from({ length: 32 }, (_, i) => (i * 37 + 11) & 255);
const OFFER: Signal = {
  kind: 'oferta',
  ufrag: 'Ab3/',
  pwd: 'Qw8+erty12345678901234567',
  fingerprint: FP,
  setup: 'actpass',
  candidates: [
    { address: '5f3a2c1e-7d1b-4c2e-9a8f-0b1c2d3e4f50.local', port: 54400 },
    { address: '192.168.0.12', port: 54401 },
  ],
};

/** Encodes text, draws it as pixels and reads it back. */
function roundTrip(text: string, scale = 4): string | null {
  const qr = encodeQr(text, 'M');
  expect(qr).not.toBeNull();
  return decodeQrRgba(qrToRgba(qr!, scale));
}

describe('QR leitura dentro do app', () => {
  it('lê de volta o mesmo texto que o encoder gerou', () => {
    for (const text of ['oi', 'MER1~o~test', 'x'.repeat(120)]) {
      expect(roundTrip(text)).toBe(text);
    }
  });

  it('lê um código grande (versões com padrões de alinhamento)', () => {
    const text = 'https://example.github.io/monster-evolution/#sala=' + 'Ab3Z-_'.repeat(60);
    expect(roundTrip(text, 3)).toBe(text);
  });

  it('lê a sala de convite inteira: do código ao link, do link ao sinal', () => {
    const code = packSignal(OFFER);
    const link = joinLink('https://example.github.io/monster-evolution/', code);
    const read = decodeQrRgba(qrToRgba(encodeQr(link, 'M')!, 4));
    expect(read).toBe(link);
    expect(unpackSignal(read!)).toEqual(OFFER);
  });

  it('lê o código de resposta, que vai no QR em modo alfanumérico (e é menor que o antigo)', () => {
    const answer: Signal = { ...OFFER, kind: 'resposta', setup: 'passive' };
    const code = packSignal(answer);
    const qr = encodeQr(code, 'M')!;
    expect(qr.mode).toBe('alnum');
    const read = decodeQrRgba(qrToRgba(qr, 4));
    expect(read).toBe(code);
    expect(unpackSignal(read!)).toEqual(answer);
    // The same answer in the old text format needs a bigger QR.
    expect(qr.version).toBeLessThan(encodeQr(packSignalV1(answer), 'M')!.version);
  });

  it('também lê com as cores invertidas (tela escura)', () => {
    const qr = encodeQr('MER1~r~inverso', 'M')!;
    const img = qrToRgba(qr, 4);
    const inverted: RgbaImage = { width: img.width, height: img.height, data: img.data.map((v, i) => (i % 4 === 3 ? 255 : 255 - v)) };
    expect(decodeQrRgba(inverted)).toBe('MER1~r~inverso');
  });

  it('imagem sem código, ou com tamanho errado, não lê nada', () => {
    const blank: RgbaImage = { width: 200, height: 200, data: new Uint8ClampedArray(200 * 200 * 4).fill(255) };
    expect(decodeQrRgba(blank)).toBeNull();
    expect(decodeQrRgba({ width: 10, height: 10, data: new Uint8ClampedArray(12) })).toBeNull();
  });
});
