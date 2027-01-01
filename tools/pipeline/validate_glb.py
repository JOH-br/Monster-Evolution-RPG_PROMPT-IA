"""Valida GLB (glTF 2.0 binário) contra o orçamento do projeto: triângulos por nível, ossos, LODs, UV, extensões e peso.

Só biblioteca padrão, para rodar sem instalar nada. Não checa a conformidade completa do glTF (para isso, use o glTF-Validator).

Uso:
    python -I tools/pipeline/validate_glb.py --nivel alto public/modelos/bipede.glb
    python -I tools/pipeline/validate_glb.py --nivel medio --json relatorio.json public/modelos/*.glb

Sai com código 1 se algum arquivo tiver erro (reprovado). Avisos não reprovam.
"""
import argparse
import json
import re
import struct
import sys
from pathlib import Path

# Orçamento de triângulos por nível: mesmo número de tests/creatureGeometry.test.ts (TRI_BUDGET).
ORCAMENTO = {"alto": 12000, "medio": 7200, "baixo": 4000}
# Limite de ossos por base (CONTRATO.md, fase 25: "até 64 ossos por base, limite para celular").
MAX_OSSOS = 64
# Meta de peso do GLB comprimido (CONTRATO.md, fase 25: "meta, a medir"). Só aviso.
META_KB = 400

MAGIC = b"glTF"
CHUNK_JSON = 0x4E4F534A
MODOS_COM_AREA = {4: "triangulos", 5: "tira", 6: "leque"}
# Extensões de compressão e textura que o projeto aceita (CONTRATO.md, seção 5).
# KHR_mesh_quantization é o que o glTF-Transform grava junto com o meshopt (quantiza os vértices).
EXTENSOES_OK = {"EXT_meshopt_compression", "KHR_mesh_quantization", "KHR_texture_basisu"}
EXTENSOES_AVISO = {"KHR_draco_mesh_compression": "o contrato escolheu meshopt; Draco fica de fora"}


def ler_glb(caminho):
    """Lê o cabeçalho e o chunk JSON de um GLB. Levanta ValueError se não for um GLB válido."""
    dados = Path(caminho).read_bytes()
    if len(dados) < 20:
        raise ValueError("arquivo menor que o cabeçalho GLB")
    magic, versao, tamanho = struct.unpack_from("<4sII", dados, 0)
    if magic != MAGIC:
        raise ValueError("não é GLB (cabeçalho 'glTF' ausente)")
    if versao != 2:
        raise ValueError(f"versão {versao}, esperada 2")
    if tamanho != len(dados):
        raise ValueError("tamanho no cabeçalho não bate com o arquivo")
    tam_json, tipo_json = struct.unpack_from("<II", dados, 12)
    if tipo_json != CHUNK_JSON:
        raise ValueError("o primeiro chunk não é JSON")
    return json.loads(dados[20 : 20 + tam_json].decode("utf-8")), len(dados)


def _contagem(gltf, indice):
    return gltf["accessors"][indice]["count"]


def triangulos_da_malha(gltf, malha):
    """Triângulos de uma malha (soma dos primitivos de triângulos, tiras e leques). Pontos e linhas não contam."""
    total = 0
    for prim in malha.get("primitives", []):
        modo = prim.get("mode", 4)
        if modo not in MODOS_COM_AREA:
            continue
        if "indices" in prim:
            n = _contagem(gltf, prim["indices"])
        else:
            n = _contagem(gltf, prim["attributes"]["POSITION"])
        total += n // 3 if modo == 4 else max(n - 2, 0)
    return total


def analisar(gltf, tamanho_bytes, nivel=None):
    """Confere um GLB já lido e devolve um dicionário com números, erros e avisos."""
    erros, avisos = [], []
    malhas = gltf.get("meshes", [])
    materiais = gltf.get("materials", [])
    imagens = gltf.get("images", [])

    tris_por_malha = [triangulos_da_malha(gltf, m) for m in malhas]
    # Cada malha conta uma vez: um personagem é uma malha com skin (o orçamento é por modelo, não por instância).
    # Peças variantes (fase 26): nós "parte.<encaixe>.<id>" e "nariz.<estilo>" trocam entre si; só uma por encaixe
    # aparece de cada vez, então o orçamento conta o resto + a maior peça de cada encaixe.
    variantes, fixas = {}, 0
    vistas = set()
    for no in gltf.get("nodes", []):
        if "mesh" not in no or no["mesh"] in vistas:
            continue
        vistas.add(no["mesh"])
        t = tris_por_malha[no["mesh"]]
        casa = re.match(r"^(parte\.[^.]+|nariz)\.", no.get("name", ""))
        if casa:
            variantes[casa.group(1)] = max(variantes.get(casa.group(1), 0), t)
        else:
            fixas += t
    fixas += sum(t for i, t in enumerate(tris_por_malha) if i not in vistas)
    triangulos = fixas + sum(variantes.values())

    ossos = [len(s.get("joints", [])) for s in gltf.get("skins", [])]
    ossos_max = max(ossos, default=0)
    if ossos_max > MAX_OSSOS:
        erros.append(f"{ossos_max} ossos, acima do limite de {MAX_OSSOS}")

    # Referências externas: o modelo deve ser autocontido (sem arquivo de terceiros ao lado).
    for item in gltf.get("buffers", []) + imagens:
        uri = item.get("uri")
        if uri and not uri.startswith("data:"):
            erros.append(f"referência externa: {uri}")

    # UV: todo primitivo com material texturizado precisa de TEXCOORD_0.
    sem_uv = 0
    for malha in malhas:
        for prim in malha.get("primitives", []):
            mat = materiais[prim["material"]] if "material" in prim else None
            if mat and _tem_textura(mat) and "TEXCOORD_0" not in prim.get("attributes", {}):
                sem_uv += 1
    if sem_uv:
        erros.append(f"{sem_uv} primitivo(s) com textura sem TEXCOORD_0 (UV)")

    # Texturas: o contrato prevê KTX2 (Basis). PNG e JPEG ficam como aviso.
    nao_comprimidas = [i for i in imagens if i.get("mimeType") in (None, "image/png", "image/jpeg")]
    if nao_comprimidas:
        avisos.append(f"{len(nao_comprimidas)} textura(s) sem KTX2 (PNG/JPEG)")

    # LODs: nós chamados LOD0, LOD1, LOD2... precisam ter menos triângulos a cada nível.
    lods = {}
    for no in gltf.get("nodes", []):
        casa = re.search(r"LOD\s*(\d+)", no.get("name", ""))
        if casa and "mesh" in no:
            lods[int(casa.group(1))] = tris_por_malha[no["mesh"]]
    for nivel_lod in sorted(lods)[1:]:
        anterior = lods[nivel_lod - 1] if nivel_lod - 1 in lods else None
        if anterior is not None and lods[nivel_lod] >= anterior:
            erros.append(f"LOD{nivel_lod} ({lods[nivel_lod]} tris) não é menor que LOD{nivel_lod - 1} ({anterior})")

    extensoes = set(gltf.get("extensionsUsed", []))
    for ext in sorted(extensoes):
        if ext in EXTENSOES_AVISO:
            avisos.append(f"{ext}: {EXTENSOES_AVISO[ext]}")
    for ext in sorted(extensoes - EXTENSOES_OK - set(EXTENSOES_AVISO)):
        avisos.append(f"extensão fora da lista aceita: {ext}")

    limite = ORCAMENTO.get(nivel) if nivel else None
    if limite is not None and triangulos > limite:
        erros.append(f"{triangulos} triângulos, acima do limite de {limite} ({nivel})")

    kb = tamanho_bytes / 1024
    if kb > META_KB:
        avisos.append(f"{kb:.0f} KB, acima da meta de {META_KB} KB (a medir)")

    return {
        "triangulos": triangulos,
        "triangulos_todas_as_pecas": sum(tris_por_malha),
        "encaixes_variantes": {k: v for k, v in sorted(variantes.items())},
        "limite": limite,
        "nivel": nivel,
        "ossos_max": ossos_max,
        "malhas": len(malhas),
        "materiais": len(materiais),
        "texturas": len(imagens),
        "animacoes": len(gltf.get("animations", [])),
        "alvos_de_forma": sum(len(p.get("targets", [])) for m in malhas for p in m.get("primitives", [])),
        "lods": {f"LOD{k}": v for k, v in sorted(lods.items())},
        "extensoes": sorted(extensoes),
        "kb": round(kb, 1),
        "erros": erros,
        "avisos": avisos,
        "aprovado": not erros,
    }


def _tem_textura(mat):
    pbr = mat.get("pbrMetallicRoughness", {})
    return any(k in mat for k in ("normalTexture", "occlusionTexture", "emissiveTexture")) or any(
        k in pbr for k in ("baseColorTexture", "metallicRoughnessTexture")
    )


def analisar_arquivo(caminho, nivel=None):
    """Lê e analisa um GLB. Arquivo inválido vira reprovação, sem derrubar o lote."""
    try:
        gltf, tamanho = ler_glb(caminho)
    except (OSError, ValueError, KeyError, json.JSONDecodeError) as e:
        return {"arquivo": str(caminho), "aprovado": False, "erros": [str(e)], "avisos": []}
    resultado = analisar(gltf, tamanho, nivel)
    resultado["arquivo"] = str(caminho)
    return resultado


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("arquivos", nargs="+", help="um ou mais .glb")
    ap.add_argument("--nivel", choices=sorted(ORCAMENTO), help="nível de detalhe do orçamento (sem ele, só mede)")
    ap.add_argument("--json", dest="saida_json", help="grava o relatório completo neste arquivo")
    args = ap.parse_args(argv)

    resultados = [analisar_arquivo(a, args.nivel) for a in args.arquivos]
    for r in resultados:
        estado = "OK" if r["aprovado"] else "REPROVADO"
        print(f"[{estado}] {r['arquivo']}")
        if "triangulos" in r:
            limite = f" / limite {r['limite']}" if r["limite"] else ""
            print(f"    triângulos {r['triangulos']}{limite} · ossos {r['ossos_max']} · malhas {r['malhas']} · materiais {r['materiais']} · texturas {r['texturas']} · {r['kb']} KB")
        for e in r["erros"]:
            print(f"    erro: {e}")
        for a in r["avisos"]:
            print(f"    aviso: {a}")

    if args.saida_json:
        Path(args.saida_json).write_text(json.dumps(resultados, ensure_ascii=False, indent=2), encoding="utf-8")
    return 0 if all(r["aprovado"] for r in resultados) else 1


if __name__ == "__main__":
    # Console do Windows costuma usar cp1252; o relatório tem acentos e "·".
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
