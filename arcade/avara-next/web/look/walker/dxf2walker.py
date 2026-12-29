"""Converts the walker's parts from Juri Munkki's original Avara DXF models (Avara_C/dxf,
MIT; see NOTICES.md) to web/look/walker/models.js, which walker.js imports.

    python3 -I web/look/walker/dxf2walker.py <Avara_C/dxf> web/look/walker/models.js

Which DXF is which part: the head is the hull's own model, the shape its HULL record names
(HULL 128, 129 and 130 in the original Avara 1.0.1 application give 215 light, 216 medium
and 217 heavy: tools/original/data/hulls.json; CWalkerActor::ReceiveConfig, Avara_C
src/Avara/Game/CWalkerActor.c 727-735); the legs are the same on every hull
(CWalkerActor::LoadParts, CWalkerActor.c 36-62), and an armed grenade or smart missile
(guido.dxf) is carried on the head.

Each 3DFACE keeps its corners as drawn; quads are split in two. Every part is made of a
few closed convex pieces (a pod, a canopy, a tube), and the DXFs wind some of them the
other way round (the mirrored half of a hull), so each face is turned to look out from the
middle of its piece. A piece that is one face alone is a sheet (the missile's wings and
thrusters) and gets both sides. A face's layer says what it is made of:
  0 shell (the team's colour: Avara's marker colour, on the hull and the legs)
  1 glass (the canopy)        2 gun (the tubes)
  3 grenade, yellow           4 grenade, red
  5 missile wings             6 missile thrusters        7 missile body
"""
import json, sys, pathlib

PARTS = {
    "light": "twisthull2",
    "medium": "midsize",
    "heavy": "Walker-Head",
    "legHigh": "Walker-Leg-High",
    "legLow": "Walker-Leg-Low",
    "grenade": "grenade",
    "missile": "guido",
}
KIND = {
    "Walker.Head.Main": 0, "Walker.Leg.High": 0, "Walker.Leg.Low": 0,
    "Walker.Head.Glass": 1, "Walker.Head.Tubes": 2,
    "grenade.yellow": 3, "grenade.red": 4,
    "smartMissile.wings": 5, "smartMissile.thrusters": 6, "smartMissile.body": 7,
}

def read(path):
    """[(layer, [[x, y, z], ...])] for every 3DFACE."""
    lines = [l.strip() for l in pathlib.Path(path).read_text(errors="replace").replace("\r\n", "\n").replace("\r", "\n").split("\n")]
    faces, cur = [], None
    for code, val in list(zip(lines[0::2], lines[1::2])) + [("0", "EOF")]:
        if code == "0":
            if cur is not None:
                pts = []
                for i in range(4):
                    p = cur["v"].get(i)
                    if p and None not in p and p not in pts:
                        pts.append(p)
                if len(pts) >= 3:
                    faces.append((cur.get("layer"), pts))
            cur = {"v": {}} if val == "3DFACE" else None
            continue
        if cur is None:
            continue
        try:
            c = int(code)
        except ValueError:
            continue
        if c == 8:
            cur["layer"] = val
        elif 10 <= c <= 33:
            cur["v"].setdefault(c % 10, [None, None, None])[c // 10 - 1] = float(val)
    return faces

sub = lambda a, b: [a[i] - b[i] for i in range(3)]
cross = lambda a, b: [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
dot = lambda a, b: sum(a[i] * b[i] for i in range(3))
key = lambda p: tuple(round(x, 3) for x in p)

def convert(name):
    faces = read(SRC / f"{name}.dxf")
    # Pieces: faces that share a corner.
    parent = list(range(len(faces)))
    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    seen = {}
    for i, (_, pts) in enumerate(faces):
        for p in pts:
            k = key(p)
            if k in seen:
                parent[find(i)] = find(seen[k])
            else:
                seen[k] = i
    pieces = {}
    for i in range(len(faces)):
        pieces.setdefault(find(i), []).append(i)
    tris, kinds, turned = [], [], 0
    for idx in pieces.values():
        corners = {key(p): p for i in idx for p in faces[i][1]}
        mid = [sum(p[a] for p in corners.values()) / len(corners) for a in range(3)]
        for i in idx:
            layer, pts = faces[i]
            if layer not in KIND:
                raise SystemExit(f"{name}: unknown layer {layer}")
            n = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))
            length = dot(n, n) ** 0.5
            centre = [sum(p[a] for p in pts) / len(pts) for a in range(3)]
            out = dot(n, sub(centre, mid)) / length
            sheet = len(idx) == 1
            if abs(out) < 0.01 and not sheet:
                raise SystemExit(f"{name}: a face of layer {layer} does not look out of its piece or into it")
            if len(pts) == 4 and abs(dot(n, sub(pts[3], pts[0]))) / length > 1e-3:
                raise SystemExit(f"{name}: a quad of layer {layer} is not flat")
            if out < 0 and not sheet:
                pts = pts[::-1]
                turned += 1
            for side in ([pts, pts[::-1]] if sheet else [pts]):
                for j in range(1, len(side) - 1):
                    tris.append([round(v, 4) for p in (side[0], side[j], side[j + 1]) for v in p])
                    kinds.append(KIND[layer])
    xs = [t[i] for t in tris for i in (0, 3, 6)]; ys = [t[i] for t in tris for i in (1, 4, 7)]; zs = [t[i] for t in tris for i in (2, 5, 8)]
    print(f"{name}: {len(faces)} faces in {len(pieces)} pieces, {len(tris)} triangles ({turned} faces turned), x {min(xs):.3f}..{max(xs):.3f} y {min(ys):.3f}..{max(ys):.3f} z {min(zs):.3f}..{max(zs):.3f}")
    return {"src": f"{name}.dxf", "tris": [v for t in tris for v in t], "kinds": kinds}

if __name__ == "__main__":
    SRC, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
    models = {part: convert(name) for part, name in PARTS.items()}
    body = ",\n".join(f"  {part}: {json.dumps(m, separators=(',', ':'))}" for part, m in models.items())
    out.write_text(
        "// Made by dxf2walker.py from Juri Munkki's original Avara DXF models (Avara_C/dxf, MIT; see\n"
        "// NOTICES.md): don't edit. Each part: `tris`, 9 numbers a triangle, wound to look outward,\n"
        "// in Avara's own units (metres) and axes (x across, y up, z forward); `kinds`, one a\n"
        "// triangle: 0 shell (the team's colour), 1 glass, 2 gun, 3 grenade yellow, 4 grenade red,\n"
        "// 5 missile wings, 6 missile thrusters, 7 missile body.\n"
        f"export const WALKER_MODELS = {{\n{body},\n}};\n"
    )
