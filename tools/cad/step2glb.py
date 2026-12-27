"""STEP assembly -> grouped GLB. spec.json: {file|files, rules:[[regex, group, material, bbox?]], tol, ang, decimate?, skip}"""

import sys, json, re, time
import numpy as np, trimesh
from OCP.STEPCAFControl import STEPCAFControl_Reader
from OCP.TDocStd import TDocStd_Document
from OCP.TCollection import TCollection_ExtendedString
from OCP.XCAFDoc import XCAFDoc_DocumentTool, XCAFDoc_ColorSurf, XCAFDoc_ColorGen
from OCP.Quantity import Quantity_Color
from OCP.TopAbs import TopAbs_SOLID
from OCP.TDF import TDF_LabelSequence, TDF_Label
from OCP.TDataStd import TDataStd_Name
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_FACE, TopAbs_REVERSED
from OCP.TopoDS import TopoDS
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.BRep import BRep_Tool
from OCP.TopLoc import TopLoc_Location
from OCP.Bnd import Bnd_Box
from OCP.BRepBndLib import BRepBndLib
import fast_simplification


def name(l):
    n = TDataStd_Name()
    return n.Get().ToExtString() if l.FindAttribute(TDataStd_Name.GetID_s(), n) else '?'


tools = []


def colour(s):
    c = Quantity_Color()
    for t in tools:
        for k in (XCAFDoc_ColorSurf, XCAFDoc_ColorGen):
            if t.GetColor(s, k, c):
                f = lambda v: int(round(255 * (12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055)))
                return 'c%02x%02x%02x' % (f(c.Red()), f(c.Green()), f(c.Blue()))


def by_colour(s, tol, ang):
    T = s.Location().Transformation()
    s = s.Located(TopLoc_Location())
    M = np.array([[T.Value(i, j) for j in range(1, 5)] for i in range(1, 4)])
    go = lambda d: (d[0] @ M[:, :3].T + M[:, 3], d[1], d[2] @ M[:, :3].T)
    BRepMesh_IncrementalMesh(s, tol, False, ang, True)
    out = {}
    e = TopExp_Explorer(s, TopAbs_SOLID)
    seen = False
    while e.More():
        so = e.Current()
        e.Next()
        seen = True
        cs = colour(so)
        x = TopExp_Explorer(so, TopAbs_FACE)
        while x.More():
            f = x.Current()
            x.Next()
            k = colour(f) or cs
            d = tess(f, None, None)
            if d:
                out.setdefault(k, []).append(d)
    if not seen:
        d = tess(s, None, None)
        return {None: go(d)} if d else {}
    r = {}
    for k, L in out.items():
        o = 0
        V = []
        F = []
        N = []
        for v, f, n in L:
            V.append(v)
            F.append(f + o)
            N.append(n)
            o += len(v)
        r[k] = go((np.vstack(V), np.vstack(F), np.vstack(N)))
    return r


def tess(s, tol, ang):
    if tol:
        BRepMesh_IncrementalMesh(s, tol, False, ang, True)
    V = []
    F = []
    N = []
    o = 0
    e = TopExp_Explorer(s, TopAbs_FACE)
    while e.More():
        f = TopoDS.Face_s(e.Current())
        loc = TopLoc_Location()
        t = BRep_Tool.Triangulation_s(f, loc)
        e.Next()
        if t is None:
            continue
        T = loc.Transformation()
        n = t.NbNodes()
        v = np.array([(lambda p: (p.X(), p.Y(), p.Z()))(t.Node(i).Transformed(T)) for i in range(1, n + 1)])
        fa = np.array([t.Triangle(i).Get() for i in range(1, t.NbTriangles() + 1)], int) - 1
        if len(fa) == 0:
            continue
        if f.Orientation() == TopAbs_REVERSED:
            fa = fa[:, ::-1]
        fn = np.cross(v[fa[:, 1]] - v[fa[:, 0]], v[fa[:, 2]] - v[fa[:, 0]])
        nn = np.zeros_like(v)
        for k in range(3):
            np.add.at(nn, fa[:, k], fn)
        nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-12)
        V.append(v)
        F.append(fa + o)
        N.append(nn)
        o += n
    if not V:
        return None
    return np.vstack(V), np.vstack(F), np.vstack(N)


def load(path):
    doc = TDocStd_Document(TCollection_ExtendedString("x"))
    r = STEPCAFControl_Reader()
    r.SetNameMode(True)
    r.SetColorMode(True)
    r.ReadFile(path)
    r.Transfer(doc)
    st = XCAFDoc_DocumentTool.ShapeTool_s(doc.Main())
    tools.append(XCAFDoc_DocumentTool.ColorTool_s(doc.Main()))
    fr = TDF_LabelSequence()
    st.GetFreeShapes(fr)
    out = []
    for i in range(1, fr.Length() + 1):
        l = fr.Value(i)
        c = TDF_LabelSequence()
        if st.IsAssembly_s(l):
            st.GetComponents_s(l, c)
            for j in range(1, c.Length() + 1):
                q = TDF_Label()
                st.GetReferredShape_s(c.Value(j), q)
                out.append((name(c.Value(j)), name(q), st.GetShape_s(c.Value(j))))
        else:
            out.append((name(l), name(l), st.GetShape_s(l)))
    out_doc.append(doc)
    return out


out_doc = []


def main(sp):
    t0 = time.time()
    b = {}
    un = set()
    for path in sp['files']:
        for nm, ref, s in load(path):
            bx = Bnd_Box()
            BRepBndLib.AddClose_s(s, bx)
            if bx.IsVoid():
                un.add(nm + ' (empty)')
                continue
            v = bx.Get()
            c = [(v[k] + v[k + 3]) / 2 for k in range(3)]
            for r in sp['rules']:
                rx, g, m = r[:3]
                w = r[3] if len(r) > 3 else None
                o = r[4] if len(r) > 4 else {}
                if not (re.fullmatch(rx, nm) or re.fullmatch(rx, ref)):
                    continue
                if w and any(not (lo <= c['xyz'.index(a)] <= hi) for a, (lo, hi) in w.items()):
                    continue
                break
            else:
                un.add(nm)
                continue
            if g is None:
                continue
            if o.get('colour', sp.get('colour')):
                for k, d in by_colour(s, o.get('tol', sp.get('tol', 0.4)), o.get('ang', sp.get('ang', 0.35))).items():
                    b.setdefault((g, k or m), []).append(d)
                continue
            d = tess(s, o.get('tol', sp.get('tol', 0.4)), o.get('ang', sp.get('ang', 0.35)))
            if d is None:
                un.add(nm + ' (no mesh)')
                continue
            V, F, N = d
            if 'dec' in o and len(F) * o['dec'] > 40:
                m0 = trimesh.Trimesh(V, F)
                m0.merge_vertices(merge_norm=True)
                V2, F2 = fast_simplification.simplify(
                    m0.vertices.astype('f4'), m0.faces.astype('i4'), target_reduction=1 - o['dec']
                )
                m1 = trimesh.Trimesh(V2, F2, process=False)
                m1 = trimesh.graph.smooth_shade(m1, angle=0.6)
                V, F, N = np.array(m1.vertices), np.array(m1.faces), np.array(m1.vertex_normals)
            if 'origin' in o:
                V = V - np.array(o['origin'])
            b.setdefault((g, m), []).append((V, F, N))
            if o.get('once'):
                sp['rules'].insert(0, [rx, None, None])
    sc = trimesh.Scene()
    tot = 0
    for (g, m), L in sorted(b.items()):
        o = 0
        V = []
        F = []
        N = []
        for v, f, n in L:
            V.append(v)
            F.append(f + o)
            N.append(n)
            o += len(v)
        V, F, N = map(np.vstack, (V, F, N))
        # STEP is Z-up millimetres, glTF is Y-up; keep mm
        R = lambda a: np.c_[a[:, 0], a[:, 2], -a[:, 1]]
        me = trimesh.Trimesh(R(V), F, vertex_normals=R(N), process=False)
        me.visual = trimesh.visual.TextureVisuals(material=trimesh.visual.material.PBRMaterial(name=m))
        sc.add_geometry(me, node_name=f'{g}__{m}', geom_name=f'{g}__{m}')
        tot += len(F)
        print(f'  {g:10}{m:10}{len(L):4} parts {len(F):7} tris')
    sc.export(sp['out'])
    print(sp['out'], tot, 'tris; unmatched', sorted(un)[:20], round(time.time() - t0, 1), 's')


main(json.load(open(sys.argv[1])))
