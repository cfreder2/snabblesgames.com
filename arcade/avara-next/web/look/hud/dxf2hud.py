"""Converts the HUD models from Juri Munkki's original Avara DXFs (Avara_C/dxf, MIT; see
NOTICES.md) to JSON: {"faces": [[[x,y,z], ...], ...], "layers": [name per face]}.
brand/look/models/dxf2json.py reads only 3DFACE; the sights are closed POLYLINEs, so this
reads both. Polygons are kept whole (they can be concave); the renderer triangulates.

    python3 -I web/look/hud/dxf2hud.py <Avara_C/dxf> web/look/hud DirInd TargetOk ...
"""
import json, sys, pathlib

def read(path):
    lines = [l.strip() for l in pathlib.Path(path).read_text(errors="replace").replace("\r", "\n").split("\n")]
    pairs = list(zip(lines[0::2], lines[1::2]))
    faces, layers = [], []
    ent, cur, poly = None, None, None

    def close_entity():
        nonlocal cur
        if ent == "3DFACE" and cur:
            pts = []
            for i in range(4):
                p = cur["v"].get(i)
                if p and None not in p and p not in pts:
                    pts.append(p)
            if len(pts) >= 3:
                faces.append(pts); layers.append(cur.get("layer"))
        elif ent == "VERTEX" and cur and poly is not None:
            p = cur["v"].get(0)
            if p and None not in p:
                poly["pts"].append(p)
        cur = None

    for code, val in pairs:
        if code == "0":
            close_entity()
            ent = val
            if val in ("3DFACE", "VERTEX"):
                cur = {"v": {}}
            if val == "POLYLINE":
                poly = {"pts": [], "layer": None}
                cur = None
            elif val == "SEQEND" and poly is not None:
                if len(poly["pts"]) >= 3:
                    faces.append(poly["pts"]); layers.append(poly["layer"])
                poly = None
            continue
        try:
            c = int(code)
        except ValueError:
            continue
        if c == 8:
            if cur is not None:
                cur["layer"] = val
            elif poly is not None and ent == "POLYLINE":
                poly["layer"] = val
        elif cur is not None and 10 <= c <= 33:
            i, axis = c % 10, c // 10 - 1
            cur["v"].setdefault(i, [None, None, None])[axis] = float(val)
    close_entity()
    return {"faces": faces, "layers": layers}

if __name__ == "__main__":
    src, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[3:]:
        m = read(src / f"{name}.dxf")
        ps = [p for f in m["faces"] for p in f]
        rng = " ".join(f"{a} {min(p[i] for p in ps):.3f}..{max(p[i] for p in ps):.3f}" for i, a in enumerate("xyz"))
        (out / f"{name}.json").write_text(json.dumps(m))
        print(f"{name}: {len(m['faces'])} faces, {rng}, layers {sorted(set(l or '' for l in m['layers']))}")
