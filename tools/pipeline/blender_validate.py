"""Checa as malhas de um .blend antes da exportação (bpy, sem interface).

Uso (Blender instalado, versão fixada na fase 25):
    blender -b assets/modelos/bipede.blend -P tools/pipeline/blender_validate.py -- --nivel alto --json relatorio.json

Por malha: triângulos (após triangulação), n-gons, arestas de borda ou com mais de duas faces, UV (existe, dentro de 0–1),
escala não aplicada, modificadores pendentes, slots de material e formas-chave.
Por armadura: número de ossos.

Não exporta GLB. A exportação e a compressão ficam fora daqui (ver docs/pipeline.md, etapa 4).
NÃO TESTADO: escrito sem Blender instalado nesta máquina. Confirmar a API na versão fixada antes de usar.
"""
import argparse
import json
import sys

import bmesh
import bpy

ORCAMENTO = {"alto": 12000, "medio": 7200, "baixo": 4000}  # igual a validate_glb.py (TRI_BUDGET do teste)
MAX_MATERIAIS = 2  # proposta de orçamento: corpo e detalhe. Medir antes de fechar.
MAX_OSSOS = 64  # CONTRATO.md, fase 25


def _args():
    """Argumentos depois de '--' (o Blender interpreta os anteriores)."""
    depois = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--nivel", choices=sorted(ORCAMENTO), default="alto")
    ap.add_argument("--json", dest="saida_json")
    return ap.parse_args(depois)


def _checar_malha(obj):
    erros, avisos = [], []
    malha = obj.data
    bm = bmesh.new()
    bm.from_mesh(malha)

    tris = sum(len(f.verts) - 2 for f in bm.faces)
    ngons = sum(1 for f in bm.faces if len(f.verts) > 4)
    if ngons:
        avisos.append(f"{ngons} n-gon(s): triangular ou quadrangular antes do bake")
    borda = sum(1 for e in bm.edges if not e.is_manifold)
    if borda:
        avisos.append(f"{borda} aresta(s) de borda ou não-variedade")

    if not malha.uv_layers:
        erros.append("sem camada UV")
    else:
        camada = bm.loops.layers.uv.active
        fora = 0
        if camada is not None:
            for f in bm.faces:
                for loop in f.loops:
                    u, v = loop[camada].uv
                    if not (0.0 <= u <= 1.0 and 0.0 <= v <= 1.0):
                        fora += 1
        if fora:
            avisos.append(f"{fora} cantos de UV fora de 0–1 (UDIM ou UV solta)")

    if any(abs(s - 1.0) > 1e-4 for s in obj.scale):
        avisos.append(f"escala não aplicada {tuple(round(s, 3) for s in obj.scale)}")
    # O modificador ARMATURE é o da skin (criado pelo parent_set): não precisa ser aplicado.
    pendentes = [m for m in obj.modifiers if m.type != "ARMATURE"]
    if pendentes:
        avisos.append(f"{len(pendentes)} modificador(es) sem aplicar")

    mats = len(obj.material_slots)
    if mats > MAX_MATERIAIS:
        erros.append(f"{mats} materiais, acima da proposta de {MAX_MATERIAIS}")

    formas = len(malha.shape_keys.key_blocks) if malha.shape_keys else 0
    bm.free()
    return {
        "objeto": obj.name,
        "triangulos": tris,
        "ngons": ngons,
        "bordas_nao_variedade": borda,
        "uv_camadas": len(malha.uv_layers),
        "materiais": mats,
        "formas_chave": formas,
        "erros": erros,
        "avisos": avisos,
    }


def _checar_armadura(obj):
    ossos = len(obj.data.bones)
    erros = [f"{ossos} ossos, acima do limite de {MAX_OSSOS}"] if ossos > MAX_OSSOS else []
    return {"objeto": obj.name, "ossos": ossos, "erros": erros, "avisos": []}


def main():
    args = _args()
    limite = ORCAMENTO[args.nivel]
    itens = []
    for obj in bpy.data.objects:
        if obj.type == "MESH":
            itens.append(_checar_malha(obj))
        elif obj.type == "ARMATURE":
            itens.append(_checar_armadura(obj))

    # O orçamento é por personagem: a soma das peças (corpo, olhos, detalhes) é que conta.
    total = sum(i["triangulos"] for i in itens if "triangulos" in i)
    resumo = {"objeto": f"TOTAL do personagem ({args.nivel})", "triangulos": total, "erros": [], "avisos": []}
    if total > limite:
        resumo["erros"].append(f"{total} triângulos somados, acima do limite de {limite}")
    itens.append(resumo)

    reprovados = [i for i in itens if i["erros"]]
    for i in itens:
        estado = "REPROVADO" if i["erros"] else "OK"
        print(f"[{estado}] {i['objeto']}")
        for e in i["erros"]:
            print(f"    erro: {e}")
        for a in i.get("avisos", []):
            print(f"    aviso: {a}")

    if args.saida_json:
        with open(args.saida_json, "w", encoding="utf-8") as f:
            json.dump({"nivel": args.nivel, "itens": itens}, f, ensure_ascii=False, indent=2)
    if reprovados:
        sys.exit(1)


main()
