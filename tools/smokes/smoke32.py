"""Fase 32: prévia dos rostos dos chefes novos (headless, sem mouse). Uso: python -I smoke32.py http://localhost:5205/ <saida>"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

NOLOCK_JS = """(() => { let el = null; const fire = () => document.dispatchEvent(new Event('pointerlockchange'));
  Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get() { return el; } });
  Element.prototype.requestPointerLock = function () { el = this; setTimeout(fire, 0); return Promise.resolve(); };
  Document.prototype.exitPointerLock = function () { if (el) { el = null; setTimeout(fire, 0); } }; })();"""

URL = sys.argv[1].rstrip('/') + '/tools/smokes/chefes.html'
OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
sys.stdout.reconfigure(encoding='utf-8')
falhas = 0
def check(nome, ok, detalhe=''):
    global falhas
    falhas += 0 if ok else 1
    print(('PASS ' if ok else 'FAIL ') + nome + (f'  [{detalhe}]' if detalhe != '' else ''), flush=True)

with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    ctx = b.new_context(viewport={'width': 1200, 'height': 420})
    ctx.add_init_script(NOLOCK_JS)
    pg = ctx.new_page()
    erros = []
    pg.on('pageerror', lambda e: erros.append(str(e)))
    pg.on('console', lambda m: erros.append(m.text) if m.type == 'error' else None)
    for giro in ('0.35', '0'):
        pg.goto(f'{URL}?giro={giro}')
        pg.wait_for_function('window.__chefesPronto === true', timeout=30000)
        cores = pg.evaluate('window.__chefes()')
        check(f'os quatro rostos desenham (giro {giro})', all(c >= 12 for c in cores), cores)
        pg.screenshot(path=str(OUT / f'chefes_rostos_giro{giro}.png'))
    check('sem erro no console', not erros, erros[:3])
    b.close()
print('OK' if falhas == 0 else f'{falhas} FALHA(S)')
sys.exit(1 if falhas else 0)
