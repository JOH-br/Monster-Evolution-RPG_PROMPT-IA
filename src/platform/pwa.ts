import { t } from '../i18n';

/**
 * Versão instalável pelo navegador (fase 39): registra o service worker (gerado no build por
 * tools/pwa) e mostra o aviso "Versão nova — Atualizar" quando o navegador baixou outra versão.
 *
 * Onde NÃO registra:
 * - no `vite dev` (o código muda a toda hora; um cache atrapalharia);
 * - no build de teste dos smokes, a não ser que o smoke peça (`?sw=1` ou `mer.teste.sw = 1`);
 * - no .exe (Electron, endereço file://) e no Android (Capacitor): lá o jogo já vem inteiro no pacote.
 * Nenhum endereço de fora é consultado: o service worker só serve os arquivos do próprio jogo.
 */

export interface AmbienteSw {
  temSw: boolean;
  producao: boolean;
  modo: string;
  protocolo: string;
  userAgent: string;
  capacitor: boolean;
  pedidoDoTeste: boolean;
}

/** Decide se o service worker entra (puro, para o teste). */
export function deveRegistrarSw(a: AmbienteSw): boolean {
  if (!a.temSw || !a.producao) return false;
  if (a.protocolo !== 'http:' && a.protocolo !== 'https:') return false; // file:// (Electron) e capacitor://
  if (/Electron\//.test(a.userAgent) || a.capacitor) return false;
  if (a.modo === 'teste') return a.pedidoDoTeste;
  return true;
}

function ambiente(): AmbienteSw {
  const g = globalThis as { Capacitor?: { isNativePlatform?: () => boolean }; MerAndroid?: unknown };
  let pedido = false;
  try {
    pedido = new URLSearchParams(location.search).get('sw') === '1' || localStorage.getItem('mer.teste.sw') === '1';
  } catch {
    pedido = false;
  }
  return {
    temSw: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
    producao: import.meta.env.PROD,
    modo: import.meta.env.MODE,
    protocolo: location.protocol,
    userAgent: navigator.userAgent,
    capacitor: !!g.MerAndroid || !!g.Capacitor?.isNativePlatform?.(),
    pedidoDoTeste: pedido,
  };
}

/** Estado para os testes de navegador (`__mer.pwa()`). */
export const estadoPwa = { registrado: false, avisoDeVersao: false, erro: '' };

function mostrarAviso(quando: ServiceWorker): void {
  if (document.querySelector('.aviso-versao')) return;
  estadoPwa.avisoDeVersao = true;
  const caixa = document.createElement('div');
  caixa.className = 'aviso-versao';
  caixa.setAttribute('role', 'status');
  const texto = document.createElement('span');
  texto.textContent = t('interface.pwa.versaoNova');
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'btn btn-small btn-primary';
  botao.dataset.action = 'atualizar-versao';
  botao.textContent = t('interface.pwa.atualizar');
  botao.addEventListener('click', () => {
    botao.disabled = true;
    quando.postMessage({ tipo: 'atualizar' });
  });
  const depois = document.createElement('button');
  depois.type = 'button';
  depois.className = 'btn btn-small btn-ghost';
  depois.textContent = t('interface.pwa.depois');
  depois.addEventListener('click', () => caixa.remove());
  caixa.append(texto, botao, depois);
  document.body.append(caixa);
}

export function registrarServiceWorker(): void {
  const a = ambiente();
  if (!deveRegistrarSw(a)) return;
  let recarregando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Só recarrega quando o jogador pediu (havia um controlador antes: é troca de versão).
    if (recarregando || !estadoPwa.avisoDeVersao) return;
    recarregando = true;
    location.reload();
  });
  const registrar = (): void => {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then((reg) => {
        estadoPwa.registrado = true;
        const vigiar = (w: ServiceWorker | null): void => {
          if (!w) return;
          const pronto = () => {
            if (w.state === 'installed' && navigator.serviceWorker.controller) mostrarAviso(w);
          };
          pronto();
          w.addEventListener('statechange', pronto);
        };
        vigiar(reg.waiting);
        reg.addEventListener('updatefound', () => vigiar(reg.installing));
      })
      .catch((err: unknown) => {
        estadoPwa.erro = String(err);
      });
  };
  if (document.readyState === 'complete') registrar();
  else window.addEventListener('load', registrar, { once: true });
}
