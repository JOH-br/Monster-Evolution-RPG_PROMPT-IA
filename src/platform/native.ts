/**
 * Native helpers (phase 21). On Android the shell adds `window.MerAndroid` (see
 * android/.../MainActivity.java) to save a picture to the gallery or share it; elsewhere the
 * browser's own download and, when it exists, the Web Share API are used.
 */
interface AndroidPictures {
  saveImage(base64: string, name: string): string;
  shareImage(base64: string, name: string): string;
}

const android = (): AndroidPictures | null => (globalThis as { MerAndroid?: AndroidPictures }).MerAndroid ?? null;

export const isAndroidApp = (): boolean => !!android();

const base64Of = (dataUrl: string) => dataUrl.slice(dataUrl.indexOf(',') + 1);

/** Saves through the app when there is one. Returns a message, or null when the browser should download. */
export function saveNative(dataUrl: string, name: string): { ok: boolean; message: string } | null {
  const a = android();
  if (!a) return null;
  const err = a.saveImage(base64Of(dataUrl), name);
  return err ? { ok: false, message: err } : { ok: true, message: 'Salvo na galeria, em Imagens › Monster Evolution.' };
}

/** Whether sharing is possible here (the app, or a browser with file sharing). */
export function canShare(): boolean {
  if (android()) return true;
  const nav = globalThis.navigator as Navigator | undefined;
  if (!nav?.canShare || typeof File === 'undefined') return false;
  try {
    return nav.canShare({ files: [new File([new Uint8Array(1)], 'x.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
}

/** Opens the share sheet. Resolves to an error message, or '' when it opened. */
export async function shareImage(dataUrl: string, name: string): Promise<string> {
  const a = android();
  if (a) return a.shareImage(base64Of(dataUrl), name);
  try {
    const blob = await (await fetch(dataUrl)).blob();
    await navigator.share({ files: [new File([blob], name, { type: 'image/png' })], title: 'Monster Evolution' });
    return '';
  } catch (e) {
    return e instanceof Error && e.name === 'AbortError' ? '' : 'Não deu para compartilhar aqui.';
  }
}
