import { clamp, damp } from '../core/math';
import { FLIGHT } from '../systems/flight';

/**
 * Câmera de voo (fase 30), matemática pura. Diz quanto a câmera de terceira pessoa (`CameraRig`)
 * se afasta, sobe e quanto o campo de visão abre e a imagem inclina, pelo estado do voo.
 * Com "Reduzir movimento" não há campo de visão extra nem inclinação (as duas coisas que mais enjoam,
 * pelas diretrizes de acessibilidade), e a câmera segue a subida com mais calma. Afastar continua:
 * ver mais do mundo ajuda e não mexe com o equilíbrio.
 */
export const CAMERA_VOO = {
  /** Distância extra (m) voando, mais um tanto pela velocidade. */
  distancia: 2.5,
  distanciaPorVelocidade: 1.5,
  /** Elevação extra (rad): vê mais o chão. */
  pitch: 0.12,
  /** Campo de visão extra máximo (graus), na velocidade máxima do voo. */
  fovMax: 8,
  /** Inclinação (rad) por rad/s de giro, com limite. */
  rolagemPorGiro: 0.04,
  rolagemMax: 0.1,
  /** Taxa com que o alvo da câmera segue a altura (por segundo). */
  taxaVerticalChao: 14,
  taxaVerticalVoo: 5,
  taxaVerticalReduzida: 3,
  /** Taxa com que os ajustes chegam ao alvo (por segundo). */
  amaciar: 3,
} as const;

export interface EntradaCameraVoo {
  voando: boolean;
  /** Velocidade horizontal (m/s). */
  velocidade: number;
  /** Giro do monstro (rad/s, positivo para a esquerda). */
  giro: number;
  /** Configuração "Reduzir movimento". */
  reduzir: boolean;
}

export interface AjusteCamera {
  /** Metros somados à distância da câmera. */
  distancia: number;
  /** Radianos somados à elevação. */
  pitch: number;
  /** Graus somados ao campo de visão. */
  fov: number;
  /** Inclinação da imagem (rad), aplicada depois do `lookAt`. */
  rolagem: number;
  /** Taxa do seguimento vertical do alvo (por segundo). */
  taxaVertical: number;
}

export const AJUSTE_NEUTRO: Readonly<AjusteCamera> = Object.freeze({ distancia: 0, pitch: 0, fov: 0, rolagem: 0, taxaVertical: CAMERA_VOO.taxaVerticalChao });

/** Alvo dos ajustes para a situação, sem amaciar. */
export function alvoCameraVoo(e: EntradaCameraVoo): AjusteCamera {
  if (!e.voando) return { ...AJUSTE_NEUTRO, taxaVertical: e.reduzir ? CAMERA_VOO.taxaVerticalReduzida : CAMERA_VOO.taxaVerticalChao };
  const v = clamp(e.velocidade / FLIGHT.horizontal, 0, 1);
  return {
    distancia: CAMERA_VOO.distancia + CAMERA_VOO.distanciaPorVelocidade * v,
    pitch: CAMERA_VOO.pitch,
    fov: e.reduzir ? 0 : CAMERA_VOO.fovMax * v,
    rolagem: e.reduzir ? 0 : clamp(-e.giro * CAMERA_VOO.rolagemPorGiro, -CAMERA_VOO.rolagemMax, CAMERA_VOO.rolagemMax),
    taxaVertical: e.reduzir ? CAMERA_VOO.taxaVerticalReduzida : CAMERA_VOO.taxaVerticalVoo,
  };
}

/** Os ajustes amaciados quadro a quadro. Com "Reduzir movimento", campo de visão e inclinação zeram na hora. */
export class CameraVoo {
  readonly atual: AjusteCamera = { ...AJUSTE_NEUTRO };

  passo(dt: number, e: EntradaCameraVoo): AjusteCamera {
    const alvo = alvoCameraVoo(e);
    const k = damp(CAMERA_VOO.amaciar, dt);
    const a = this.atual;
    a.distancia += (alvo.distancia - a.distancia) * k;
    a.pitch += (alvo.pitch - a.pitch) * k;
    if (e.reduzir) {
      a.fov = 0;
      a.rolagem = 0;
    } else {
      a.fov += (alvo.fov - a.fov) * k;
      a.rolagem += (alvo.rolagem - a.rolagem) * k;
    }
    a.taxaVertical = alvo.taxaVertical;
    return a;
  }
}
