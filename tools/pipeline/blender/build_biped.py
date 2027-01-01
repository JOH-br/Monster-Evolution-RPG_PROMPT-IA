"""Gera a base procedural do Bípede no Blender e exporta o GLB sem compressão (fase 25, piloto do pipeline).

ATENÇÃO: isto é um placeholder de pipeline, não arte final. A forma vem de primitivas; a escultura, a retopologia e o
bake autorais continuam sendo a etapa de arte (docs/pipeline.md, seção 2.2). Serve para provar a cadeia
Blender → GLB → meshopt → validate_glb.py, e para o portão de aprovação na galeria.

Uso:
    blender -b --factory-startup -P tools/pipeline/blender/build_biped.py -- --blend assets/modelos/bipede_base.blend --glb assets/modelos/build/bipede_base.glb
"""
import argparse
import sys
from pathlib import Path

import bmesh
import bpy


def _args():
    depois = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--blend", required=True, help=".blend de origem (fora do Git)")
    ap.add_argument("--glb", required=True, help="GLB sem compressão, para o glTF-Transform")
    return ap.parse_args(depois)


def _esfera(nome, raio, local):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=raio, location=local)
    ob = bpy.context.active_object
    ob.name = nome
    return ob


def _cilindro(nome, raio, altura, local, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=raio, depth=altura, location=local, rotation=rot)
    ob = bpy.context.active_object
    ob.name = nome
    return ob


def _corpo():
    """Tronco, cabeça, braços e pernas como primitivas unidas numa malha só."""
    partes = [
        _esfera("tronco", 0.45, (0, 0, 0.9)),
        _esfera("cabeca", 0.32, (0, 0, 1.5)),
        _cilindro("bracoE", 0.11, 0.6, (0.55, 0, 1.0), rot=(0, 0.9, 0)),
        _cilindro("bracoD", 0.11, 0.6, (-0.55, 0, 1.0), rot=(0, -0.9, 0)),
        _cilindro("pernaE", 0.15, 0.7, (0.18, 0, 0.35)),
        _cilindro("pernaD", 0.15, 0.7, (-0.18, 0, 0.35)),
    ]
    bpy.ops.object.select_all(action="DESELECT")
    for p in partes:
        p.select_set(True)
    bpy.context.view_layer.objects.active = partes[0]
    bpy.ops.object.join()
    corpo = bpy.context.active_object
    corpo.name = "Bipede_base"

    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=0.0005)
    bpy.ops.uv.smart_project(angle_limit=66.0, island_margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.shade_smooth()

    pele = bpy.data.materials.new("pele")
    pele.use_nodes = False
    pele.diffuse_color = (0.55, 0.85, 0.45, 1.0)
    corpo.data.materials.append(pele)
    return corpo


def _esqueleto():
    """Seis ossos: quadril, cabeça, dois braços e duas pernas. Os pesos vêm do ajuste automático."""
    bpy.ops.object.armature_add(location=(0, 0, 0))
    arm_obj = bpy.context.active_object
    arm_obj.name = "Bipede_esqueleto"
    arm = arm_obj.data
    arm.name = "Bipede_esqueleto"

    bpy.ops.object.mode_set(mode="EDIT")
    for b in list(arm.edit_bones):
        arm.edit_bones.remove(b)
    definicoes = {
        "quadril": ((0, 0, 0.6), (0, 0, 1.0), None),
        "cabeca": ((0, 0, 1.1), (0, 0, 1.75), "quadril"),
        "bracoE": ((0.3, 0, 1.2), (0.75, 0, 0.9), "quadril"),
        "bracoD": ((-0.3, 0, 1.2), (-0.75, 0, 0.9), "quadril"),
        "pernaE": ((0.18, 0, 0.7), (0.18, 0, 0.0), "quadril"),
        "pernaD": ((-0.18, 0, 0.7), (-0.18, 0, 0.0), "quadril"),
    }
    criados = {}
    for nome, (cabeca, cauda, pai) in definicoes.items():
        osso = arm.edit_bones.new(nome)
        osso.head, osso.tail = cabeca, cauda
        if pai:
            osso.parent = criados[pai]
        criados[nome] = osso
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def _amarrar(corpo, arm_obj):
    bpy.ops.object.select_all(action="DESELECT")
    corpo.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")


def main():
    args = _args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    corpo = _corpo()
    arm_obj = _esqueleto()
    _amarrar(corpo, arm_obj)

    Path(args.blend).parent.mkdir(parents=True, exist_ok=True)
    Path(args.glb).parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(args.blend).resolve()))
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=str(Path(args.glb).resolve()),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_animations=False,
        export_skins=True,
    )
    print(f"BIPEDE_OK {args.glb}")


main()
