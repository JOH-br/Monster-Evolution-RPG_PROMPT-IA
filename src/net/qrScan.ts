/**
 * Leitura de QR (pura, sem câmera e sem DOM): desenha a matriz do encoder (qr.ts) como pixels RGBA e
 * decodifica uma imagem RGBA com jsQR (Apache-2.0, JavaScript puro, sem código nativo). A câmera e as
 * fotos ficam na camada de UI (ui/qrScanner.ts); aqui só fica o que dá para testar no Node.
 */
import jsQR from 'jsqr';
import type { QrCode } from './qr';

/** Pixels RGBA no formato do ImageData do navegador: 4 bytes por pixel, linha a linha. */
export interface RgbaImage {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Margem clara em módulos (a especificação pede 4). */
const QUIET_ZONE = 4;

/** Desenha o código em preto sobre branco, cada módulo com `scale` pixels. */
export function qrToRgba(qr: QrCode, scale = 4): RgbaImage {
  const px = (qr.size + QUIET_ZONE * 2) * scale;
  const data = new Uint8ClampedArray(px * px * 4).fill(255);
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (!qr.modules[r][c]) continue;
      for (let y = 0; y < scale; y++) {
        for (let x = 0; x < scale; x++) {
          const i = (((r + QUIET_ZONE) * scale + y) * px + (c + QUIET_ZONE) * scale + x) * 4;
          data[i] = 0;
          data[i + 1] = 0;
          data[i + 2] = 0;
        }
      }
    }
  }
  return { data, width: px, height: px };
}

/**
 * Procura um QR na imagem e devolve o texto dele, ou null quando não acha nenhum.
 * Tenta também com as cores invertidas (tela escura, código claro). Imagem com tamanho errado: null.
 */
export function decodeQrRgba(img: RgbaImage): string | null {
  if (img.width < 1 || img.height < 1 || img.data.length !== img.width * img.height * 4) return null;
  const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
  return code ? code.data : null;
}
