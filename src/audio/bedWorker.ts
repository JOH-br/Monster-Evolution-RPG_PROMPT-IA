import type { OverlayId, SoundscapeId } from '../data/soundscapes';
import { renderOverlayBed, renderSoundscapeBed } from './beds';

/**
 * Worker dos leitos (fase 29): renderiza um leito fora da linha principal (15 a 30 ms no PC,
 * mais no celular) para a troca de bioma não travar o quadro. Recebe a chave (`leito:id` ou
 * `camada:id`) e devolve as amostras por transferência (sem cópia).
 */
const scope = self as unknown as {
  onmessage: ((e: MessageEvent<{ key: string }>) => void) | null;
  postMessage(msg: unknown, transfer: Transferable[]): void;
};

scope.onmessage = (e) => {
  const [kind, id] = e.data.key.split(':');
  const data = kind === 'leito' ? renderSoundscapeBed(id as SoundscapeId) : renderOverlayBed(id as OverlayId);
  scope.postMessage({ key: e.data.key, data }, [data.buffer]);
};
