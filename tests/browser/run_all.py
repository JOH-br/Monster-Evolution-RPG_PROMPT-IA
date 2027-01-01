"""Executor único dos testes de navegador (fase 35).

Ordem:
  1. gera o build de teste (vite build --mode teste → dist-teste/, com window.__mer);
  2. sobe o preview numa porta livre;
  3. roda todos os smokes (tests/browser/smoke*.py), cada um com a própria pasta de saída;
  4. confere o build publicado (dist/): window.__mer NÃO pode existir;
  5. resume "N/M passed" e para o preview que ele mesmo subiu.

Uso:
  python -I tests/browser/run_all.py [--skip-build] [--only 07,12] [--out pasta] [--software] [--jobs N] [--timeout S] [--repetir N]

Sai com 0 só se todos os smokes passarem. Variáveis MER_CANAL e MER_SOFTWARE: veja mer_comum.py.
"""
import argparse
import os
import re
import shutil
import socket
import subprocess
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent.parent
VITE = RAIZ / 'node_modules' / 'vite' / 'bin' / 'vite.js'

for _fluxo in (sys.stdout, sys.stderr):
    if hasattr(_fluxo, 'reconfigure'):
        _fluxo.reconfigure(encoding='utf-8')


def porta_livre() -> int:
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


def node() -> str:
    exe = shutil.which('node')
    if not exe:
        raise SystemExit('node não encontrado no PATH')
    return exe


def build(modo: str | None, pasta: str) -> None:
    cmd = [node(), str(VITE), 'build', '--outDir', pasta]
    if modo:
        cmd += ['--mode', modo]
    print('»', ' '.join(cmd[1:]), flush=True)
    r = subprocess.run(cmd, cwd=RAIZ, capture_output=True, text=True, encoding='utf-8', errors='replace')
    if r.returncode != 0:
        print(r.stdout[-3000:], r.stderr[-3000:])
        raise SystemExit(f'build falhou ({pasta})')


class Preview:
    """vite preview numa porta livre; para só o processo que ele mesmo subiu."""

    def __init__(self, pasta: str, saida: Path):
        self.porta = porta_livre()
        self.url = f'http://localhost:{self.porta}/'
        self.log = open(saida / f'preview-{pasta}.log', 'w', encoding='utf-8')
        self.proc = subprocess.Popen(
            # --bypass-lock: convive com outro preview do mesmo projeto (o de quem está desenvolvendo)
            [node(), str(VITE), 'preview', '--port', str(self.porta), '--strictPort', '--bypass-lock', '--outDir', pasta],
            cwd=RAIZ,
            stdout=self.log,
            stderr=subprocess.STDOUT,
        )
        fim = time.time() + 30
        while time.time() < fim:
            if self.proc.poll() is not None:
                break
            try:
                with urllib.request.urlopen(self.url, timeout=2) as r:
                    if r.status == 200:
                        return
            except OSError:
                time.sleep(0.3)
        self.parar()
        print(Path(self.log.name).read_text(encoding='utf-8', errors='replace')[-2000:])
        raise SystemExit('o preview não respondeu')

    def parar(self) -> None:
        if self.proc.poll() is None:
            self.proc.terminate()
            try:
                self.proc.wait(10)
            except subprocess.TimeoutExpired:
                self.proc.kill()
        self.log.close()


RESUMO = re.compile(r'^(\d+)/(\d+) passed', re.M)


def rodar_smoke(script: Path, url: str, saida: Path, extra: list[str], timeout: int) -> dict:
    pasta = saida / script.stem
    pasta.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    try:
        r = subprocess.run(
            [sys.executable, '-I', str(script), url, str(pasta), *extra],
            capture_output=True,
            text=True,
            encoding='utf-8',
            errors='replace',
            timeout=timeout,
        )
        texto, rc = r.stdout + ('\n' + r.stderr if r.stderr.strip() else ''), r.returncode
    except subprocess.TimeoutExpired as e:
        texto, rc = (e.stdout or '') if isinstance(e.stdout, str) else '', -9
        texto += f'\nTEMPO ESGOTADO ({timeout} s)'
    (pasta / 'saida.txt').write_text(texto, encoding='utf-8')
    m = RESUMO.findall(texto)
    ok, total = (int(m[-1][0]), int(m[-1][1])) if m else (0, 0)
    falhas = [l[5:] for l in texto.splitlines() if l.startswith('FAIL ')]
    passou = rc == 0 and total > 0 and ok == total and not falhas
    return {'nome': script.stem, 'ok': ok, 'total': total, 'rc': rc, 'passou': passou, 'falhas': falhas, 'seg': time.time() - t0, 'texto': texto}


def conferir_publicado(saida: Path) -> dict:
    """O build publicado não pode ter a API de depuração (critério da fase 35)."""
    sys.path.insert(0, str(AQUI))
    from mer_comum import lancar  # noqa: E402  (injeta NOLOCK_JS)
    from playwright.sync_api import sync_playwright

    build(None, 'dist')
    pv = Preview('dist', saida)
    checks = []
    try:
        with sync_playwright() as p:
            b = lancar(p)
            pg = b.new_page(viewport={'width': 1280, 'height': 720})
            erros = []
            pg.on('pageerror', lambda e: erros.append(str(e)))
            pg.goto(pv.url)
            pg.wait_for_selector('[data-action=novo-jogo]', timeout=30000)
            pg.wait_for_timeout(500)
            checks.append(('título abre no build publicado', True))
            checks.append(('window.__mer ausente no build publicado', pg.evaluate('typeof window.__mer') == 'undefined'))
            checks.append(('sem erros de página no build publicado', not erros))
            b.close()
    finally:
        pv.parar()
    js = ''.join(f.read_text(encoding='utf-8', errors='replace') for f in (RAIZ / 'dist' / 'assets').glob('*.js'))
    checks.append(('código de depuração fora do pacote publicado', 'debugState' not in js and '.__mer=' not in js))
    texto = '\n'.join(('PASS ' if ok else 'FAIL ') + n for n, ok in checks)
    (saida / 'publicado.txt').write_text(texto, encoding='utf-8')
    ok = sum(1 for _, v in checks if v)
    return {'nome': 'publicado', 'ok': ok, 'total': len(checks), 'rc': 0, 'passou': ok == len(checks),
            'falhas': [n for n, v in checks if not v], 'seg': 0, 'texto': texto}


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--skip-build', action='store_true', help='usa o dist-teste/ que já existe')
    ap.add_argument('--only', default='', help='números ou nomes dos smokes, separados por vírgula (ex.: 07,12,orcamento)')
    ap.add_argument('--out', default=str(AQUI / 'saida'), help='pasta de saída (capturas e logs)')
    ap.add_argument('--software', action='store_true', help='WebGL por software (SwiftShader)')
    ap.add_argument('--jobs', type=int, default=1, help='smokes ao mesmo tempo (padrão 1: medidas de FPS ficam estáveis)')
    ap.add_argument('--timeout', type=int, default=900, help='segundos por smoke')
    ap.add_argument('--repetir', type=int, default=0, help='roda de novo um smoke que falhou, até N vezes (no GitHub: 1, por causa do WebGL lento)')
    ap.add_argument('--sem-publicado', action='store_true', help='pula a conferência do build publicado')
    a = ap.parse_args()

    saida = Path(a.out).resolve()
    saida.mkdir(parents=True, exist_ok=True)
    extra = ['--software'] if a.software else []
    if a.software:
        os.environ['MER_SOFTWARE'] = '1'

    scripts = sorted(AQUI.glob('smoke*.py'))
    if a.only:
        filtros = [f.strip() for f in a.only.split(',') if f.strip()]
        scripts = [s for s in scripts if any(s.stem.startswith('smoke' + f.zfill(2)) or f in s.stem for f in filtros)]
    if not scripts:
        raise SystemExit('nenhum smoke escolhido')
    pulados = []
    if a.software:
        # Smokes marcados com PRECISA_GPU = True dependem de tempo real a cada quadro: sem GPU, ficam de fora.
        pulados = [s for s in scripts if re.search(r'^PRECISA_GPU = True', s.read_text(encoding='utf-8'), re.M)]
        scripts = [s for s in scripts if s not in pulados]
        for s in pulados:
            print(f'pulado {s.stem:24} (precisa de GPU)', flush=True)

    if not a.skip_build:
        build('teste', 'dist-teste')
    pv = Preview('dist-teste', saida)
    print(f'preview de teste em {pv.url} (pid {pv.proc.pid})', flush=True)
    resultados = []
    try:
        with ThreadPoolExecutor(max_workers=max(1, a.jobs)) as ex:
            futuros = [ex.submit(rodar_smoke, s, pv.url, saida, extra, a.timeout) for s in scripts]
            for s, f in zip(scripts, futuros):
                r = f.result()
                tentativa = 1
                while not r['passou'] and tentativa <= a.repetir:
                    print(f"       {r['nome']}: {r['ok']}/{r['total']}, repetindo (tentativa {tentativa + 1})", flush=True)
                    for falha in r['falhas'][:8]:
                        print('         ·', falha, flush=True)
                    tentativa += 1
                    r = rodar_smoke(s, pv.url, saida, extra, a.timeout)
                    r['nome'] += f' (tentativa {tentativa})'
                resultados.append(r)
                marca = 'ok ' if r['passou'] else 'FALHOU'
                print(f"{marca:6} {r['nome']:24} {r['ok']}/{r['total']}  ({r['seg']:.0f} s)", flush=True)
                for falha in r['falhas'][:8]:
                    print('         ·', falha, flush=True)
                if not r['passou'] and not r['falhas']:
                    print('         · saída:', r['texto'][-600:].replace('\n', '\n           '), flush=True)
    finally:
        pv.parar()

    if not a.sem_publicado and not a.only:
        r = conferir_publicado(saida)
        resultados.append(r)
        print(f"{'ok ' if r['passou'] else 'FALHOU':6} {'publicado':24} {r['ok']}/{r['total']}", flush=True)
        for falha in r['falhas']:
            print('         ·', falha, flush=True)

    passaram = sum(1 for r in resultados if r['passou'])
    checks = sum(r['ok'] for r in resultados)
    total_checks = sum(r['total'] for r in resultados)
    extra_pulados = f', {len(pulados)} pulados sem GPU' if pulados else ''
    print(f'\n{passaram}/{len(resultados)} passed  ({checks}/{total_checks} verificações{extra_pulados})', flush=True)
    return 0 if passaram == len(resultados) else 1


if __name__ == '__main__':
    sys.exit(main())
