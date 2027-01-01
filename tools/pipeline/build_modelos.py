"""Refaz os modelos GLB das 5 bases do zero: receitas do jogo → Blender (segundo plano) → meshopt → validação.

Um comando só (fases 25 e 26):
    python -I tools/pipeline/build_modelos.py [--bases bipede,lesma] [--niveis alto,baixo] [--paralelo 3]

Passos:
1. `node tools/pipeline/exportar_receitas.mjs` grava as receitas canônicas (assets/modelos/build/receitas.json).
2. Para cada base e nível, o Blender roda `blender/build_bases.py` em modo de fundo (-b) e grava o GLB cru em
   assets/modelos/build/ (e o .blend de origem em assets/modelos/, fora do Git).
3. glTF-Transform (MIT, versão fixa, só na máquina de build) comprime com EXT_meshopt_compression em public/modelos/.
4. `validate_glb.py` confere orçamento de triângulos (corpo + a maior peça de cada encaixe), ossos e peso.
5. Grava public/modelos/manifesto.json (arquivo, base, nível, triângulos, ossos, KB, SHA-256 e autor = o projeto).

Sai com código 1 se algum passo falhar ou algum GLB reprovar.
"""
import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "tools" / "pipeline"))  # -I não inclui a pasta do script no caminho

import validate_glb as vg  # noqa: E402

BASES = ["bipede", "quadrupede", "cauda", "nuvem", "lesma"]
NIVEIS = ["alto", "baixo"]
GLTF_TRANSFORM = "@gltf-transform/cli@4.5.1"
BLENDER_PADRAO = "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe"
AUTOR = "Monster Evolution: gerado pelos scripts de tools/pipeline (sem arquivo de terceiros)"


def arquivo(base, nivel):
    return f"{base}{'_baixo' if nivel == 'baixo' else ''}.glb"


def rodar(cmd, **kw):
    print("  $ " + " ".join(str(c) for c in cmd[:6]) + (" ..." if len(cmd) > 6 else ""), flush=True)
    return subprocess.run(cmd, cwd=RAIZ, capture_output=True, text=True, encoding="utf-8", errors="replace", **kw)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--bases", default=",".join(BASES))
    ap.add_argument("--niveis", default=",".join(NIVEIS))
    ap.add_argument("--paralelo", type=int, default=3)
    ap.add_argument("--blender", default=os.environ.get("BLENDER", BLENDER_PADRAO))
    ap.add_argument("--sem-comprimir", action="store_true", help="copia o GLB cru (sem meshopt), para depurar")
    a = ap.parse_args(argv)
    bases = [b for b in a.bases.split(",") if b]
    niveis = [n for n in a.niveis.split(",") if n]
    build = RAIZ / "assets" / "modelos" / "build"
    publico = RAIZ / "public" / "modelos"
    build.mkdir(parents=True, exist_ok=True)
    publico.mkdir(parents=True, exist_ok=True)

    print("1. receitas", flush=True)
    r = rodar([shutil.which("node") or "node", "tools/pipeline/exportar_receitas.mjs"], stdin=subprocess.DEVNULL)
    print(r.stdout.strip())
    if r.returncode:
        print(r.stderr)
        return 1

    print("2. Blender (modo de fundo)")
    script = RAIZ / "tools" / "pipeline" / "blender" / "build_bases.py"
    filas = [(b, n) for b in bases for n in niveis]
    rodando, relatorios, falhas = [], {}, []
    inicio = time.time()
    while filas or rodando:
        while filas and len(rodando) < max(1, a.paralelo):
            b, n = filas.pop(0)
            cmd = [a.blender, "-b", "--factory-startup", "-P", str(script), "--", "--receitas", str(build / "receitas.json"),
                   "--base", b, "--nivel", n, "--saida", str(build / arquivo(b, n))]
            if n == "alto":
                cmd += ["--blend", str(RAIZ / "assets" / "modelos" / f"{b}.blend")]
            # Saída num arquivo (um PIPE lido só no fim enche e trava o Blender).
            log = open(build / f"{arquivo(b, n)}.log", "w", encoding="utf-8", errors="replace")
            p = subprocess.Popen(cmd, cwd=RAIZ, stdout=log, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL)
            rodando.append((b, n, p, log))
        time.sleep(0.5)
        for item in list(rodando):
            b, n, p, log = item
            if p.poll() is None:
                continue
            rodando.remove(item)
            log.close()
            saida = (build / f"{arquivo(b, n)}.log").read_text(encoding="utf-8", errors="replace")
            linha = next((l for l in saida.splitlines() if l.startswith("RELATORIO ")), None)
            avesso = json.loads(linha[len("RELATORIO "):]).get("avesso", []) if linha else []
            if avesso:
                print(f"  AVESSO {arquivo(b, n)}: peças com faces para dentro: {avesso}")
            if p.returncode or not linha or avesso:
                falhas.append(arquivo(b, n))
                print(f"  FALHOU {arquivo(b, n)}\n" + "\n".join(saida.splitlines()[-25:]))
            else:
                relatorios[arquivo(b, n)] = json.loads(linha[len("RELATORIO "):])
                print(f"  ok {arquivo(b, n)} ({time.time() - inicio:.0f} s)", flush=True)
    if falhas:
        return 1

    print("3. meshopt")
    npx = shutil.which("npx") or "npx"
    for b in bases:
        for n in niveis:
            cru, final = build / arquivo(b, n), publico / arquivo(b, n)
            if a.sem_comprimir:
                shutil.copyfile(cru, final)
                continue
            r = rodar([npx, "--yes", GLTF_TRANSFORM, "meshopt", str(cru), str(final)], stdin=subprocess.DEVNULL)
            if r.returncode or not final.exists():
                print(r.stdout[-2000:], r.stderr[-2000:])
                return 1

    print("4. validação")
    manifesto, ok = [], True
    for b in bases:
        for n in niveis:
            final = publico / arquivo(b, n)
            res = vg.analisar_arquivo(final, n)
            gltf, _ = vg.ler_glb(final)
            extras = (gltf.get("scenes") or [{}])[0].get("extras", {})
            estado = "OK" if res["aprovado"] else "REPROVADO"
            print(f"  [{estado}] {final.name}: {res.get('triangulos')} tris (limite {res.get('limite')}), {res.get('ossos_max')} ossos, {res.get('kb')} KB, {res.get('alvos_de_forma')} shape keys")
            for e in res["erros"]:
                print(f"    erro: {e}")
            ok = ok and res["aprovado"] and extras.get("autor", "").startswith("Monster Evolution")
            manifesto.append({
                "arquivo": final.name,
                "base": b,
                "nivel": n,
                "triangulos": res.get("triangulos"),
                "triangulos_todas_as_pecas": res.get("triangulos_todas_as_pecas"),
                "ossos": res.get("ossos_max"),
                "kb": res.get("kb"),
                "shape_keys": res.get("alvos_de_forma"),
                "pecas": sorted((relatorios.get(final.name) or {}).get("pecas", {})),
                "sha256": hashlib.sha256(final.read_bytes()).hexdigest(),
                "autor": extras.get("autor", ""),
            })
    antigo = publico / "manifesto.json"
    anteriores = {m["arquivo"]: m for m in json.loads(antigo.read_text(encoding="utf-8"))["modelos"]} if antigo.exists() else {}
    for m in manifesto:
        anteriores[m["arquivo"]] = m
    antigo.write_text(
        json.dumps({"gerador": "tools/pipeline/build_modelos.py", "autor": AUTOR, "modelos": [anteriores[k] for k in sorted(anteriores)]}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    print(f"5. manifesto: {antigo.relative_to(RAIZ)} ({len(anteriores)} modelos)")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
