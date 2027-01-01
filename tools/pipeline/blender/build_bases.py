"""Modela uma base de monstro no Blender (modo de fundo) e exporta o GLB com esqueleto, peças e shape keys.

Entrada: as receitas canônicas exportadas do jogo (tools/pipeline/exportar_receitas.mjs). Cada peça (o corpo, cada
parte do corpo e cada nariz) vira uma malha própria:

1. Grafo de pele: cada primitiva da receita vira um nó (esfera) ou uma corrente de nós (cápsula), e as primitivas
   que se tocam se ligam pela menor distância (árvore geradora). O modificador Skin transforma o grafo numa malha
   de quadriláteros com anéis de aresta em cada nó, e a Subdivisão (Catmull-Clark) arredonda.
2. Retopologia por projeção: os vértices são puxados para a superfície da escultura (o mesmo campo de distância
   do jogo, união suave das primitivas), com suavização entre as rodadas. Fica a topologia do Skin com a forma da
   escultura.
3. Tubos (chifres, garras, espinhos, dentes): anéis ao longo da linha, como no jogo, com ponta redonda ou fina.
4. Pesos: do osso de cada primitiva, pela distância (mesma fórmula do jogo); tubos num osso só.
5. Cor: COLOR_0 com a cor da região na paleta neutra (o jogo repinta pela paleta do genoma); atributo _TUBO marca
   os vértices de tubo.
6. Shape keys no corpo: boca, sorriso, bravo e surpresa (cabeça).

Uso:
    blender -b --factory-startup -P build_bases.py -- --receitas receitas.json --base bipede --nivel alto \
        --saida bipede.glb [--blend bipede.blend]
"""
import argparse
import json
import math
import sys

import bmesh
import bpy
import numpy as np

NIVEIS = {"alto": {"lados": 8, "escala": 1.0}, "baixo": {"lados": 5, "escala": 0.34}}
# Orçamento de triângulos por peça no alto (o baixo usa 34%). Corpo + a maior peça de cada encaixe + nariz = 10,9 mil,
# abaixo dos 12 mil do alto; no baixo, 3,7 mil, abaixo dos 4 mil.
ORCAMENTO = {"corpo": 5000, "cabeca": 500, "chifres": 700, "orelhas": 700, "bracos": 2000, "costas": 1000, "cauda": 700, "nariz": 300}
# Cores neutras por região (só para quem abre o GLB fora do jogo; o jogo repinta pela paleta).
CORES = {
    "body": (0.70, 0.56, 0.36),
    "belly": (0.98, 0.88, 0.67),
    "accent": (0.16, 0.57, 0.50),
    "dark": (0.05, 0.04, 0.05),
    "core": (1.0, 0.45, 0.06),
    "light": (0.95, 0.92, 0.85),
    "mouth": (0.35, 0.05, 0.06),
}


def _args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--receitas", required=True)
    p.add_argument("--base", required=True)
    p.add_argument("--nivel", choices=list(NIVEIS), default="alto")
    p.add_argument("--saida", required=True)
    p.add_argument("--blend")
    return p.parse_args(argv)


def bl(v):
    """Do jogo (Y para cima, Z para a frente) para o Blender (Z para cima). O exportador desfaz na volta."""
    return (v[0], -v[2], v[1])


# ---------- campo de distância (igual a src/render/sculpt/field.ts) ----------


def prim_dist(p, P):
    a = np.array(p["a"], dtype=np.float64)
    if "b" not in p:
        if "scale" in p:
            s = p["r"] * np.array(p["scale"], dtype=np.float64)
            d = P - a
            k0 = np.linalg.norm(d / s, axis=1)
            k1 = np.linalg.norm(d / (s * s), axis=1)
            return np.where(k1 < 1e-9, -s.min(), k0 * (k0 - 1) / np.maximum(k1, 1e-9))
        return np.linalg.norm(P - a, axis=1) - p["r"]
    b = np.array(p["b"], dtype=np.float64) - a
    q = P - a
    l2 = max(float(b @ b), 1e-9)
    t = np.clip(q @ b / l2, 0, 1)
    r = p["r"] + (p.get("r2", p["r"]) - p["r"]) * t
    return np.linalg.norm(q - t[:, None] * b, axis=1) - r


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def campo(prims, P):
    d = None
    for p in prims:
        pd = prim_dist(p, P)
        d = pd if d is None else smin(d, pd, p["k"])
    return d


def gradiente(prims, P, e):
    g = np.zeros_like(P)
    for i in range(3):
        o = np.zeros(3)
        o[i] = e
        g[:, i] = (campo(prims, P + o) - campo(prims, P - o)) / (2 * e)
    return g


# ---------- pele ----------


def esboco(bm, p):
    """A primitiva como malha fechada (esfera, elipsoide ou cápsula afunilada), em coordenadas do jogo."""
    a = np.array(p["a"], dtype=np.float64)
    if "b" not in p:
        s = np.array(p.get("scale", [1, 1, 1]), dtype=np.float64) * p["r"]
        g = bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=1)
        for v in g["verts"]:
            v.co = bl(a + np.array([v.co.x, v.co.y, v.co.z]) * s)
        return
    b = np.array(p["b"], dtype=np.float64)
    r1, r2 = p["r"], p.get("r2", p["r"])
    d = b - a
    L = float(np.linalg.norm(d))
    ex = _norm(d) if L > 1e-9 else np.array([0, 1.0, 0])
    ref = np.array([1.0, 0, 0]) if abs(ex[0]) < 0.9 else np.array([0, 0, 1.0])
    u = _norm(np.cross(ex, ref))
    w = np.cross(ex, u)
    # Cápsula: hemisfério em a (raio r1), anéis ao longo do eixo, hemisfério em b (raio r2).
    aneis, lados = [], 16
    for i in range(7):
        t = i / 6 * (math.pi / 2)
        aneis.append((a - ex * r1 * math.cos(t), r1 * math.sin(t)))
    n = max(2, int(L / max(0.01, min(r1, r2) * 0.5)))
    for i in range(1, n):
        t = i / n
        aneis.append((a + d * t, r1 + (r2 - r1) * t))
    for i in range(7):
        t = (6 - i) / 6 * (math.pi / 2)
        aneis.append((b + ex * r2 * math.cos(t), r2 * math.sin(t)))
    vs = []
    for c, r in aneis:
        if r < 1e-6:
            vs.append([bm.verts.new(bl(c))])
            continue
        vs.append([bm.verts.new(bl(c + (u * math.cos(k / lados * 2 * math.pi) + w * math.sin(k / lados * 2 * math.pi)) * r)) for k in range(lados)])
    for i in range(len(vs) - 1):
        A, B = vs[i], vs[i + 1]
        for k in range(lados):
            k2 = (k + 1) % lados
            if len(A) == 1:
                bm.faces.new((A[0], B[k2], B[k]))
            elif len(B) == 1:
                bm.faces.new((A[k], A[k2], B[0]))
            else:
                bm.faces.new((A[k], A[k2], B[k2], B[k]))


def malha_pele(nome, prims, nivel, orcamento):
    """Volume das primitivas → Remesh em voxels (só a casca de fora, sem dobras) → suavização e projeção no campo
    da escultura → Decimação simétrica (erro quadrático) até o orçamento → projeção final. Modificadores aplicados."""
    me = bpy.data.meshes.new(nome)
    bm = bmesh.new()
    for p in prims:
        esboco(bm, p)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(nome, me)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    ext = np.array([np.array(p["a"]) for p in prims] + [np.array(p["b"]) for p in prims if "b" in p])
    tam = float(np.ptp(ext, axis=0).max()) + 2 * max(p["r"] for p in prims)
    rmin = min(min(p["r"], p.get("r2", p["r"])) * (min(p["scale"]) if "scale" in p else 1) for p in prims)
    rem = obj.modifiers.new("voxel", "REMESH")
    rem.mode = "VOXEL"
    rem.voxel_size = max(tam / 150, min(tam / 64, rmin / 2.2))
    rem.adaptivity = 0
    rem.use_smooth_shade = True
    bpy.ops.object.modifier_apply(modifier=rem.name)
    projetar(obj, prims)
    t = tris(obj)
    if t > orcamento:
        dec = obj.modifiers.new("dec", "DECIMATE")
        dec.decimate_type = "COLLAPSE"
        dec.ratio = orcamento / t * 0.98
        dec.use_symmetry = True
        dec.symmetry_axis = "X"
        bpy.ops.object.modifier_apply(modifier=dec.name)
        projetar(obj, prims, rodadas=3, suave=False)
    obj.select_set(False)
    return obj


def vizinhos(me):
    n = len(me.vertices)
    ed = np.zeros(len(me.edges) * 2, dtype=np.int64)
    me.edges.foreach_get("vertices", ed)
    ed = ed.reshape(-1, 2)
    grau = np.bincount(ed.ravel(), minlength=n).astype(np.float64)
    return ed, np.maximum(grau, 1)


def projetar(obj, prims, rodadas=14, suave=True):
    me = obj.data
    n = len(me.vertices)
    co = np.zeros(n * 3)
    me.vertices.foreach_get("co", co)
    # Do Blender de volta ao jogo para avaliar o campo.
    P = co.reshape(-1, 3)[:, [0, 2, 1]] * np.array([1, 1, -1])
    ed, grau = vizinhos(me)
    tam = max(1e-3, float(np.ptp(P, axis=0).max()))
    e = tam * 0.004
    cap = tam * 0.04
    for r in range(rodadas):
        # Suavização (Laplace), mais forte no começo, nula na última rodada.
        lam = 0.5 * (1 - r / max(1, rodadas - 1)) if suave else 0
        if lam > 0:
            soma = np.zeros_like(P)
            np.add.at(soma, ed[:, 0], P[ed[:, 1]])
            np.add.at(soma, ed[:, 1], P[ed[:, 0]])
            P = P + lam * (soma / grau[:, None] - P)
        for _ in range(3):
            f = campo(prims, P)
            g = gradiente(prims, P, e)
            g2 = np.maximum((g * g).sum(1), 1e-12)
            step = (f / g2)[:, None] * g
            mag = np.linalg.norm(step, axis=1)
            step *= np.minimum(1, cap / np.maximum(mag, 1e-12))[:, None]
            P = P - step
    B = P[:, [0, 2, 1]] * np.array([1, -1, 1])
    me.vertices.foreach_set("co", B.ravel())
    me.update()


# ---------- tubos ----------


def _norm(v):
    l = np.linalg.norm(v)
    return v / l if l > 1e-12 else v


def tubo(bm, t, lados):
    pts = [np.array(p, dtype=np.float64) for p in t["pts"]]
    radii = list(t["radii"])
    if t.get("round"):
        d = _norm(pts[-1] - pts[-2])
        r = radii[-1]
        base = pts[-1]
        for f, s in ((0.55, 0.82), (0.9, 0.42), (1, 0)):
            pts.append(base + d * r * f)
            radii.append(r * s)
    ref = np.array([0.0, 1.0, 0.0])
    aneis = []
    for i in range(len(pts)):
        tg = _norm(pts[min(len(pts) - 1, i + 1)] - pts[max(0, i - 1)])
        if abs(tg @ ref) > 0.95:
            ref = np.array([1.0, 0, 0]) if abs(tg[0]) < 0.9 else np.array([0, 0, 1.0])
        u = _norm(np.cross(tg, ref))
        w = np.cross(u, tg)
        ref = w
        r = radii[i]
        if r <= 1e-5:
            aneis.append([bm.verts.new(bl(pts[i]))])
            continue
        anel = []
        for s in range(lados):
            a = s / lados * math.pi * 2
            anel.append(bm.verts.new(bl(pts[i] + (u * math.cos(a) + w * math.sin(a)) * r)))
        aneis.append(anel)
    for i in range(len(aneis) - 1):
        a, b = aneis[i], aneis[i + 1]
        if len(a) == 1 and len(b) == 1:
            continue
        # Mesma ordem do tube() do jogo (normais para fora): anel i, anel i+1, avançando no sentido do anel.
        for s in range(lados):
            s2 = (s + 1) % lados
            if len(b) == 1:
                bm.faces.new((a[s], b[0], a[s2]))
            elif len(a) == 1:
                bm.faces.new((a[0], b[s], b[s2]))
            else:
                bm.faces.new((a[s], b[s], b[s2], a[s2]))
    # Tampas nas pontas abertas: o anel gira ao contrário do eixo, então a ordem crescente olha para trás (início)
    # e a decrescente para a frente (fim). Normais para fora, como as laterais.
    if len(aneis[0]) > 1:
        bm.faces.new(aneis[0])
    if len(aneis[-1]) > 1:
        bm.faces.new(list(reversed(aneis[-1])))


# ---------- pesos, cores, shape keys ----------


def pesos_e_cores(obj, prims, tubos, nomes_osso, tam):
    """Pesos (4 ossos, fórmula do jogo) e cor neutra por região. Vértices de tubo: osso do tubo."""
    me = obj.data
    n = len(me.vertices)
    co = np.zeros(n * 3)
    me.vertices.foreach_get("co", co)
    P = co.reshape(-1, 3)[:, [0, 2, 1]] * np.array([1, 1, -1])
    tubo_de = np.full(n, -1)
    if "_tubo_de" in me.attributes:
        tmp = np.zeros(n)
        me.attributes["_tubo_de"].data.foreach_get("value", tmp)
        tubo_de = tmp.astype(np.int64)
    W = np.zeros((n, len(nomes_osso)))
    cor = np.zeros((n, 3))
    if prims:
        D = np.stack([np.maximum(0, prim_dist(p, P)) for p in prims], 1)
        best = D.min(1, keepdims=True)
        h = tam / 44
        rw = np.exp(-(D - best) / (h * 0.9))
        bw = np.exp(-D * 9 - (D - best) * 18)
        for i, p in enumerate(prims):
            W[:, nomes_osso.index(p["bone"])] += bw[:, i]
            cor += rw[:, i : i + 1] * np.array(CORES[p["region"]])
        cor /= rw.sum(1, keepdims=True)
    for j, t in enumerate(tubos):
        m = tubo_de == j
        W[m] = 0
        W[m, nomes_osso.index(t["bone"])] = 1
        cor[m] = CORES[t["region"]]
    # Quatro maiores, normalizados, corte em 0,02.
    vgs = {nome: obj.vertex_groups.new(name=nome) for nome in nomes_osso}
    top = np.argsort(-W, axis=1)[:, :4]
    for v in range(n):
        ws = W[v, top[v]]
        s = ws.sum()
        if s <= 0:
            continue
        for k in range(4):
            w = ws[k] / s
            if w >= 0.02:
                vgs[nomes_osso[top[v, k]]].add([v], float(w), "REPLACE")
    # Cor por canto de face (o exportador lê do atributo ativo).
    ca = me.color_attributes.new("Cor", "FLOAT_COLOR", "POINT")
    rgba = np.concatenate([cor, np.ones((n, 1))], 1)
    ca.data.foreach_set("color", rgba.ravel())
    me.color_attributes.active_color = ca
    # _TUBO: 1 nos vértices de tubo (o jogo usa a cor do tubo do genoma).
    at = me.attributes.new("_TUBO", "FLOAT", "POINT")
    at.data.foreach_set("value", (tubo_de >= 0).astype(np.float64))
    if "_tubo_de" in me.attributes:
        me.attributes.remove(me.attributes["_tubo_de"])
    return W


def shape_keys(obj, kit, W, nomes_osso):
    """Expressões na pele da cabeça: deslocamentos suaves em volta da boca, das bochechas e da testa."""
    me = obj.data
    n = len(me.vertices)
    co = np.zeros(n * 3)
    me.vertices.foreach_get("co", co)
    P = co.reshape(-1, 3)[:, [0, 2, 1]] * np.array([1, 1, -1])
    h = kit["head"]
    c = np.array(h["c"])
    r = h["r"]
    cab = np.zeros(n)
    for nome in ("head", "jaw"):
        if nome in nomes_osso:
            cab += W[:, nomes_osso.index(nome)]
    soma = W.sum(1)
    cab = np.where(soma > 0, cab / np.maximum(soma, 1e-9), 0)
    frente = np.clip((P[:, 2] - c[2]) / (0.5 * r), 0, 1)
    boca = c + np.array([0, h["mouthY"] * r, h["mouthZ"] * r])

    def bolha(centro, sigma):
        d2 = ((P - centro) ** 2).sum(1)
        return np.exp(-d2 / (2 * (sigma * r) ** 2)) * cab * frente

    defs = {
        # Boca: o queixo desce e o lábio de baixo recua.
        "boca": [(boca + np.array([0, -0.12 * r, 0]), 0.24, np.array([0, -0.1, -0.03]))],
        # Sorriso: bochechas sobem e saem.
        "sorriso": [(boca + np.array([s * 0.42 * r, 0.16 * r, -0.08 * r]), 0.2, np.array([s * 0.02, 0.07, 0.04])) for s in (-1, 1)],
        # Bravo: a testa desce sobre os olhos e avança.
        "bravo": [(c + np.array([0, 0.5 * r, 0.75 * r]), 0.3, np.array([0, -0.07, 0.03]))],
        # Surpresa: a testa sobe.
        "surpresa": [(c + np.array([0, 0.5 * r, 0.75 * r]), 0.32, np.array([0, 0.08, 0]))],
    }
    obj.shape_key_add(name="Basis", from_mix=False)
    for nome, bolhas in defs.items():
        sk = obj.shape_key_add(name=nome, from_mix=False)
        D = np.zeros_like(P)
        for centro, sigma, delta in bolhas:
            D += bolha(centro, sigma)[:, None] * (delta * r)
        Q = P + D
        B = Q[:, [0, 2, 1]] * np.array([1, -1, 1])
        sk.data.foreach_set("co", B.ravel())


# ---------- esqueleto ----------


def esqueleto(kit):
    arm = bpy.data.armatures.new("esqueleto")
    obj = bpy.data.objects.new("esqueleto", arm)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    filhos = {}
    for b in kit["bones"]:
        if b["parent"]:
            filhos.setdefault(b["parent"], []).append(b)
    eb = {}
    escala = kit["torsoR"]
    for b in kit["bones"]:
        e = arm.edit_bones.new(b["name"])
        pos = np.array(b["pos"])
        e.head = bl(pos)
        fs = [f for f in filhos.get(b["name"], []) if np.linalg.norm(np.array(f["pos"]) - pos) > 0.02]
        if fs:
            alvo = np.mean([f["pos"] for f in fs], axis=0)
        else:
            pai = next((p for p in kit["bones"] if p["name"] == b["parent"]), None)
            d = pos - np.array(pai["pos"]) if pai else np.array([0, 1.0, 0])
            alvo = pos + _norm(d if np.linalg.norm(d) > 1e-4 else np.array([0, 1.0, 0])) * escala * 0.35
        if np.linalg.norm(alvo - pos) < 1e-3:
            alvo = pos + np.array([0, escala * 0.3, 0])
        e.tail = bl(alvo)
        eb[b["name"]] = e
    for b in kit["bones"]:
        if b["parent"]:
            eb[b["name"]].parent = eb[b["parent"]]
    bpy.ops.object.mode_set(mode="OBJECT")
    return obj


def peca(nome, piece, nivel, nomes_osso, arm, tam, orcamento):
    """Uma peça: pele das primitivas + tubos, pesos, cor; presa ao esqueleto."""
    prims = piece["prims"]
    tubos = piece["tubes"]
    if not prims and not tubos:
        return None
    if prims:
        # Os tubos não são dizimados: a pele fica com o que sobra do orçamento.
        # Peça pequena e fina (nariz chato) com poucos triângulos vira do avesso na projeção: piso de 200.
        orc = max(200, int(orcamento * NIVEIS[nivel]["escala"]))
        obj = malha_pele(nome, prims, nivel, max(orc * 0.35, orc - tris_tubos(tubos, NIVEIS[nivel]["lados"])))
    else:
        me = bpy.data.meshes.new(nome)
        obj = bpy.data.objects.new(nome, me)
        bpy.context.scene.collection.objects.link(obj)
    me = obj.data
    if tubos:
        bm = bmesh.new()
        bm.from_mesh(me)
        antes = len(bm.verts)
        marca = []
        for j, t in enumerate(tubos):
            n0 = len(bm.verts)
            tubo(bm, t, NIVEIS[nivel]["lados"])
            marca.append((n0, len(bm.verts), j))
        bm.to_mesh(me)
        bm.free()
        at = me.attributes.new("_tubo_de", "FLOAT", "POINT")
        val = np.full(len(me.vertices), -1.0)
        for a, b, j in marca:
            val[a:b] = j
        at.data.foreach_set("value", val)
        del antes
    for p in me.polygons:
        p.use_smooth = True
    W = pesos_e_cores(obj, prims, tubos, nomes_osso, tam)
    obj.parent = arm
    mod = obj.modifiers.new("esqueleto", "ARMATURE")
    mod.object = arm
    return obj, W


def tris_tubos(tubos, lados):
    n = 0
    for t in tubos:
        aneis = len(t["pts"]) + (3 if t.get("round") else 0)
        n += (aneis - 1) * lados * 2 + 2 * (lados - 2)
    return n


def tris(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def volume(obj):
    """Volume com sinal da malha (positivo = faces para fora)."""
    me = obj.data
    me.calc_loop_triangles()
    co = np.zeros(len(me.vertices) * 3)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    tri = np.zeros(len(me.loop_triangles) * 3, dtype=np.int64)
    me.loop_triangles.foreach_get("vertices", tri)
    a, b, c = (co[tri.reshape(-1, 3)[:, i]] for i in range(3))
    return float(np.einsum("ij,ij->i", a, np.cross(b, c)).sum() / 6)


def main():
    a = _args()
    dados = json.load(open(a.receitas, encoding="utf-8"))
    kit = dados["bases"][a.base]
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    nomes_osso = [b["name"] for b in kit["bones"]]
    arm = esqueleto(kit)
    todos = [np.array(p["a"]) for p in kit["body"]["prims"]]
    tam = float(np.ptp(np.array(todos), axis=0).max()) + 2 * kit["torsoR"]
    rel = {"base": a.base, "nivel": a.nivel, "pecas": {}}
    corpo, W = peca("corpo", kit["body"], a.nivel, nomes_osso, arm, tam, ORCAMENTO["corpo"])
    shape_keys(corpo, kit, W, nomes_osso)
    rel["pecas"]["corpo"] = tris(corpo)
    rel["avesso"] = []
    if volume(corpo) <= 0:
        rel["avesso"].append("corpo")
    for slot, pecas in kit["parts"].items():
        for pid, piece in pecas.items():
            r = peca(f"parte.{slot}.{pid}", piece, a.nivel, nomes_osso, arm, tam, ORCAMENTO[slot])
            if r:
                rel["pecas"][f"parte.{slot}.{pid}"] = tris(r[0])
                if volume(r[0]) <= 0:
                    rel["avesso"].append(f"parte.{slot}.{pid}")
    for estilo, piece in kit["noses"].items():
        r = peca(f"nariz.{estilo}", piece, a.nivel, nomes_osso, arm, tam, ORCAMENTO["nariz"])
        if r:
            rel["pecas"][f"nariz.{estilo}"] = tris(r[0])
            if volume(r[0]) <= 0:
                rel["avesso"].append(f"nariz.{estilo}")
    # Metadados: autor (o projeto), base e nível.
    bpy.context.scene["autor"] = "Monster Evolution (gerado por tools/pipeline/blender/build_bases.py)"
    bpy.context.scene["base"] = a.base
    bpy.context.scene["nivel"] = a.nivel
    bpy.ops.export_scene.gltf(
        filepath=a.saida,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_skins=True,
        export_all_influences=False,
        export_influence_nb=4,
        export_morph=True,
        export_morph_normal=False,
        export_animations=False,
        export_materials="NONE",
        export_vertex_color="ACTIVE",
        export_attributes=True,
        export_extras=True,
        export_def_bones=False,
    )
    if a.blend:
        bpy.ops.wm.save_as_mainfile(filepath=a.blend, compress=True)
    print("RELATORIO " + json.dumps(rel))


if __name__ == "__main__":
    main()
