"""Base comum dos testes de navegador (fase 35).

Todo smoke importa este módulo logo no começo. Ao importar:
- o Playwright passa a injetar NOLOCK_JS em toda página e contexto novos, ANTES do primeiro clique
  (o jogo pede trava do ponteiro e, no Windows, o Chrome, mesmo sem janela, prenderia o cursor real);
- `check` registra cada verificação e `fim` imprime "N/M passed", grava results.json e sai com 1 se algo falhou.

Variáveis de ambiente:
- MER_CANAL: "chrome" (padrão, o Chrome instalado) ou "chromium" (o do Playwright, usado no GitHub).
- MER_SOFTWARE=1 (ou --software na linha de comando): WebGL por software (SwiftShader), sem GPU.
  Nesse modo o passo do jogo pode chegar a 0,25 s (só no build de teste), para a simulação seguir o
  relógio, e as verificações de FPS viram informação. Os smokes com PRECISA_GPU = True são pulados.
"""
import json
import os
import sys
from pathlib import Path

NOLOCK_JS = """(() => { let el = null; const fire = () => document.dispatchEvent(new Event('pointerlockchange'));
  Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get() { return el; } });
  Element.prototype.requestPointerLock = function () { el = this; setTimeout(fire, 0); return Promise.resolve(); };
  Document.prototype.exitPointerLock = function () { if (el) { el = null; setTimeout(fire, 0); } }; })();"""

SOFTWARE = '--software' in sys.argv or os.environ.get('MER_SOFTWARE') == '1'
CANAL = os.environ.get('MER_CANAL', 'chrome')
RESULTADOS = []

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')


# Sem GPU o jogo roda a poucos quadros por segundo; com o passo limitado a 50 ms ele anda em câmera lenta
# e as verificações de tempo real falham. O build de teste (só ele) aceita um teto maior por esta chave.
RELOGIO_JS = "try { localStorage.setItem('mer.teste.dtMax', '0.25'); } catch (e) {}"


def _nolock_patch():
    from playwright.sync_api import Browser

    if getattr(Browser, '_nolock', False):
        return
    new_page, new_context = Browser.new_page, Browser.new_context

    def b_new_context(self, *a, **k):
        c = new_context(self, *a, **k)
        c.add_init_script(NOLOCK_JS)
        if SOFTWARE:
            c.add_init_script(RELOGIO_JS)
        return c

    def b_new_page(self, *a, **k):
        p = new_page(self, *a, **k)
        p.add_init_script(NOLOCK_JS)
        if SOFTWARE:
            p.add_init_script(RELOGIO_JS)
        return p

    Browser.new_context, Browser.new_page, Browser._nolock = b_new_context, b_new_page, True


_nolock_patch()


def lancar(p, args=None):
    """Abre o navegador SEMPRE sem janela (o mouse do dono é sagrado)."""
    extra = list(args or [])
    if SOFTWARE:
        extra += ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
    kw = {'headless': True, 'args': extra}
    if CANAL != 'chromium':
        kw['channel'] = CANAL
    return p.chromium.launch(**kw)


def check(name, ok, detail=''):
    RESULTADOS.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  [{str(detail)[:300]}]' if detail != '' else ''), flush=True)


def fim(out=None):
    falhas = [n for n, ok in RESULTADOS if not ok]
    print(f'\n{len(RESULTADOS) - len(falhas)}/{len(RESULTADOS)} passed', flush=True)
    if out is not None:
        Path(out).mkdir(parents=True, exist_ok=True)
        (Path(out) / 'results.json').write_text(json.dumps(RESULTADOS, ensure_ascii=False, indent=1), encoding='utf-8')
    sys.exit(1 if falhas or not RESULTADOS else 0)
