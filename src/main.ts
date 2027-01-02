import './styles/main.css';
import './styles/v2.css';
import { Game } from './game';
import { loadSettings, type DeviceInfo } from './core/settings';
import { browserStore } from './core/storage';
import { installDebugApi } from './jogo/depuracao';
import { ativarModelosGlb } from './render/glb/glbLibrary';

function detectDevice(): DeviceInfo {
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return { touch: coarse || (navigator.maxTouchPoints > 0 && !window.matchMedia?.('(pointer: fine)').matches) };
}

async function boot(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#game');
  const ui = document.querySelector<HTMLElement>('#ui');
  if (!canvas || !ui) throw new Error('index.html sem #game ou #ui');

  const store = browserStore();
  const device = detectDevice();
  document.documentElement.classList.toggle('is-touch', device.touch);

  // ARTE (fases 25 e 26): os modelos GLB das bases entram antes do primeiro monstro. Se algum arquivo faltar,
  // aquela base continua no modelo esculpido; um erro aqui nunca impede o jogo de abrir.
  try {
    await ativarModelosGlb();
  } catch (err) {
    console.warn('Modelos GLB indisponíveis; seguindo com os esculpidos.', err);
  }

  try {
    const game = new Game(canvas, ui, store, device, loadSettings(store, device));
    // API de depuração (window.__mer): só no build de teste e no servidor de desenvolvimento.
    if (import.meta.env.DEV || import.meta.env.MODE === 'teste') installDebugApi(game);
    // A LAN invitation link (…#sala=CODE, from the QR): straight to the join screen, then a clean address.
    const hash = location.hash;
    if (hash.startsWith('#sala=')) {
      history.replaceState(null, '', location.pathname + location.search);
      game.openLanJoin(hash.slice(6));
    }
  } catch (err) {
    console.error(err);
    ui.innerHTML =
      '<div class="screen fatal"><div class="panel"><h2>Não foi possível iniciar o 3D</h2>' +
      '<p>Este navegador ou dispositivo não liberou o WebGL. Atualize o navegador ou ative a aceleração de hardware.</p></div></div>';
  }
}

void boot();
