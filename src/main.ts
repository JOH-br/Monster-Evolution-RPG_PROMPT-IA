import './styles/main.css';
import './styles/v2.css';
import { Game } from './game';
import { loadSettings, type DeviceInfo } from './core/settings';
import { browserStore } from './core/storage';
import { installDebugApi } from './jogo/depuracao';
import { ativarModelosGlb } from './render/glb/glbLibrary';
import { definirIdioma, t } from './i18n';
import { usarModoDaltonismo } from './core/daltonismo';
import { registrarServiceWorker } from './platform/pwa';

function detectDevice(): DeviceInfo {
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return {
    touch: coarse || (navigator.maxTouchPoints > 0 && !window.matchMedia?.('(pointer: fine)').matches),
    idiomas: navigator.languages?.length ? navigator.languages : [navigator.language],
  };
}

async function boot(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#game');
  const ui = document.querySelector<HTMLElement>('#ui');
  if (!canvas || !ui) throw new Error('index.html sem #game ou #ui');

  const store = browserStore();
  const device = detectDevice();
  document.documentElement.classList.toggle('is-touch', device.touch);
  const settings = loadSettings(store, device);
  // Fase 39: o idioma vem antes das telas (na primeira vez, o do sistema). Sem o arquivo, fica o pt-BR.
  try {
    await definirIdioma(settings.ui.idioma);
  } catch (err) {
    console.warn(err);
  }
  usarModoDaltonismo(settings.access.daltonismo);
  canvas.setAttribute('aria-label', t('jogo.main.mundoDoJogo'));

  // ARTE (fases 25 e 26): os modelos GLB das bases entram antes do primeiro monstro. Se algum arquivo faltar,
  // aquela base continua no modelo esculpido; um erro aqui nunca impede o jogo de abrir.
  try {
    await ativarModelosGlb();
  } catch (err) {
    console.warn('Modelos GLB indisponíveis; seguindo com os esculpidos.', err);
  }

  try {
    const game = new Game(canvas, ui, store, device, settings);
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
    const painel = document.createElement('div');
    painel.className = 'screen fatal';
    const caixa = document.createElement('div');
    caixa.className = 'panel';
    const h2 = document.createElement('h2');
    h2.textContent = t('jogo.main.semWebglTitulo');
    const p = document.createElement('p');
    p.textContent = t('jogo.main.semWebglTexto');
    caixa.append(h2, p);
    painel.append(caixa);
    ui.replaceChildren(painel);
  }
}

void boot();
// Fase 39: versão instalável pelo navegador (só no build publicado, fora do .exe e do Android).
registrarServiceWorker();
