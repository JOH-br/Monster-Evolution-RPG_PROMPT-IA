"""Testes do validate_glb.py. Montam GLBs pequenos em memória, sem arquivo de arte e sem Blender.

Rodar: python -I tools/pipeline/tests/test_validate_glb.py
"""
import json
import struct
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # -I não inclui a pasta do script no caminho

import validate_glb as vg  # noqa: E402


def montar_glb(malhas, ossos=0, uv=True, uri_textura=None, extensoes=()):
    """Monta um GLB válido com uma malha por item de `malhas`: (nome, triângulos).

    Os índices são zeros (triângulos degenerados). O validador conta triângulos, não checa a geometria.
    """
    binario = bytearray()
    views, acessores = [], []

    def acessor(dados, count, tipo, comp):
        binario.extend(b"\0" * ((-len(binario)) % 4))
        views.append({"buffer": 0, "byteOffset": len(binario), "byteLength": len(dados)})
        binario.extend(dados)
        acessores.append({"bufferView": len(views) - 1, "componentType": comp, "count": count, "type": tipo})
        return len(acessores) - 1

    pos = acessor(struct.pack("<9f", 0, 0, 0, 1, 0, 0, 0, 1, 0), 3, "VEC3", 5126)
    uvi = acessor(struct.pack("<6f", 0, 0, 1, 0, 0, 1), 3, "VEC2", 5126) if uv else None

    meshes, nos = [], []
    for nome, n_tris in malhas:
        idx = acessor(struct.pack(f"<{3 * n_tris}H", *([0] * 3 * n_tris)), 3 * n_tris, "SCALAR", 5123)
        attrs = {"POSITION": pos}
        prim = {"attributes": attrs, "indices": idx}
        if uvi is not None:
            attrs["TEXCOORD_0"] = uvi
        if uri_textura is not None:
            prim["material"] = 0
        meshes.append({"name": nome, "primitives": [prim]})
        nos.append({"name": nome, "mesh": len(meshes) - 1})

    gltf = {
        "asset": {"version": "2.0"},
        "extensionsUsed": list(extensoes),
        "buffers": [{"byteLength": len(binario)}],
        "bufferViews": views,
        "accessors": acessores,
        "meshes": meshes,
    }
    if uri_textura is not None:
        gltf["images"] = [{"uri": uri_textura}] if uri_textura.startswith("http") else [{"mimeType": "image/png"}]
        gltf["textures"] = [{"source": 0}]
        gltf["materials"] = [{"pbrMetallicRoughness": {"baseColorTexture": {"index": 0}}}]
    if ossos:
        juntas = list(range(len(nos), len(nos) + ossos))
        nos += [{"name": f"osso{i}"} for i in range(ossos)]
        gltf["skins"] = [{"joints": juntas}]
    gltf["nodes"] = nos

    corpo = json.dumps(gltf).encode("utf-8")
    corpo += b" " * ((-len(corpo)) % 4)
    binario += b"\0" * ((-len(binario)) % 4)
    blocos = struct.pack("<II", len(corpo), vg.CHUNK_JSON) + corpo
    if binario:
        blocos += struct.pack("<II", len(binario), 0x004E4942) + bytes(binario)
    return struct.pack("<4sII", b"glTF", 2, 12 + len(blocos)) + blocos


class ValidarGlb(unittest.TestCase):
    def analisar(self, glb, nivel=None):
        with tempfile.TemporaryDirectory() as pasta:
            caminho = Path(pasta) / "modelo.glb"
            caminho.write_bytes(glb)
            return vg.analisar_arquivo(caminho, nivel)

    def test_conta_triangulos_e_aprova_dentro_do_orcamento(self):
        r = self.analisar(montar_glb([("corpo", 10)]), "baixo")
        self.assertEqual(r["triangulos"], 10)
        self.assertTrue(r["aprovado"], r["erros"])

    def test_reprova_acima_do_orcamento_do_nivel(self):
        r = self.analisar(montar_glb([("corpo", vg.ORCAMENTO["baixo"] + 1)]), "baixo")
        self.assertFalse(r["aprovado"])
        self.assertTrue(any("triângulos" in e for e in r["erros"]))

    def test_mesmo_modelo_passa_no_nivel_alto(self):
        glb = montar_glb([("corpo", vg.ORCAMENTO["baixo"] + 1)])
        self.assertTrue(self.analisar(glb, "alto")["aprovado"])

    def test_pecas_variantes_contam_so_a_maior_de_cada_encaixe(self):
        # Corpo 3000 + chifres (máx. 900) + braços (máx. 2500) + nariz (máx. 200) = 6600, embora a soma seja 9700.
        malhas = [("corpo", 3000), ("parte.chifres.a", 900), ("parte.chifres.b", 400), ("parte.bracos.a", 2500),
                  ("parte.bracos.b", 2500), ("nariz.chato", 200), ("nariz.tromba", 200)]
        r = self.analisar(montar_glb(malhas), "baixo")
        self.assertEqual(r["triangulos"], 6600)
        self.assertEqual(r["triangulos_todas_as_pecas"], 9700)
        self.assertEqual(r["encaixes_variantes"], {"nariz": 200, "parte.bracos": 2500, "parte.chifres": 900})
        self.assertFalse(r["aprovado"])
        self.assertTrue(self.analisar(montar_glb(malhas), "medio")["aprovado"])

    def test_reprova_mais_de_64_ossos(self):
        r = self.analisar(montar_glb([("corpo", 4)], ossos=vg.MAX_OSSOS + 1))
        self.assertFalse(r["aprovado"])
        self.assertEqual(r["ossos_max"], vg.MAX_OSSOS + 1)

    def test_aceita_exatamente_64_ossos(self):
        self.assertTrue(self.analisar(montar_glb([("corpo", 4)], ossos=vg.MAX_OSSOS))["aprovado"])

    def test_acusa_referencia_externa(self):
        r = self.analisar(montar_glb([("corpo", 4)], uri_textura="https://example.com/pele.png"))
        self.assertFalse(r["aprovado"])
        self.assertTrue(any("externa" in e for e in r["erros"]))

    def test_textura_sem_uv_reprova(self):
        r = self.analisar(montar_glb([("corpo", 4)], uv=False, uri_textura="pele.png"))
        self.assertFalse(r["aprovado"])
        self.assertTrue(any("TEXCOORD_0" in e for e in r["erros"]))

    def test_sem_textura_nao_exige_uv(self):
        self.assertTrue(self.analisar(montar_glb([("corpo", 4)], uv=False))["aprovado"])

    def test_lod_precisa_diminuir(self):
        r = self.analisar(montar_glb([("LOD0", 100), ("LOD1", 200)]))
        self.assertFalse(r["aprovado"])
        self.assertTrue(any("LOD1" in e for e in r["erros"]))

    def test_lod_decrescente_passa(self):
        r = self.analisar(montar_glb([("LOD0", 200), ("LOD1", 100), ("LOD2", 40)]))
        self.assertTrue(r["aprovado"], r["erros"])
        self.assertEqual(r["lods"], {"LOD0": 200, "LOD1": 100, "LOD2": 40})

    def test_meshopt_nao_gera_aviso_e_draco_gera(self):
        meshopt = self.analisar(montar_glb([("corpo", 4)], extensoes=["EXT_meshopt_compression", "KHR_mesh_quantization"]))
        self.assertEqual(meshopt["avisos"], [])
        draco = self.analisar(montar_glb([("corpo", 4)], extensoes=["KHR_draco_mesh_compression"]))
        self.assertTrue(any("Draco" in a for a in draco["avisos"]))

    def test_nao_e_glb_reprova_sem_derrubar(self):
        with tempfile.TemporaryDirectory() as pasta:
            caminho = Path(pasta) / "falso.glb"
            caminho.write_bytes(b"x" * 64)
            r = vg.analisar_arquivo(caminho, "baixo")
        self.assertFalse(r["aprovado"])
        self.assertIn("glTF", r["erros"][0])

    def test_versao_errada_reprova(self):
        glb = bytearray(montar_glb([("corpo", 4)]))
        struct.pack_into("<I", glb, 4, 1)
        self.assertFalse(self.analisar(bytes(glb))["aprovado"])

    def test_main_sai_com_codigo_1_quando_reprova(self):
        with tempfile.TemporaryDirectory() as pasta:
            caminho = Path(pasta) / "grande.glb"
            caminho.write_bytes(montar_glb([("corpo", vg.ORCAMENTO["baixo"] + 1)]))
            self.assertEqual(vg.main(["--nivel", "baixo", str(caminho)]), 1)
            self.assertEqual(vg.main(["--nivel", "alto", str(caminho)]), 0)


if __name__ == "__main__":
    unittest.main()
