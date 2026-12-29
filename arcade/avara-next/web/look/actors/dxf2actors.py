"""Converts the actors' shapes from Juri Munkki's original Avara DXF models (Avara_C/dxf,
MIT; see NOTICES.md) to web/look/actors/models.js, which actors.js imports.

    python3 -I web/look/actors/dxf2actors.py <Avara_C/dxf> web/look/actors/models.js

It reads the DXFs with walker/dxf2walker.py's reader and writes the same form (`tris`, 9
numbers a triangle, in Avara's own units, metres, and axes: x across, y up, z forward;
`kinds`, one a triangle), so the actors are drawn the way the walker and the missile are.

Which DXF is which (the BSP resource each actor loads by default in Avara_C, matched to
the DXF Juri made it from by its bounds):
  guard    GuardGun.dxf     CGuardActor.h kGuardBSP 800 (CGuardActor.c: iShape)
  ufo      superufo.dxf     CUfo.c: ProgramLongVar(iShape, 808)
  scout    ScoutCopter.dxf  CScout.c: kScoutBSP 220
  goody    powerup.dxf      CGoody.c: ProgramLongVar(iShape, 240)
  plasma   missile.dxf      CPlayerMissile.c: kPlayerMissileBSP 203 (the HECTOR's shot)
  bolt     Bolt.dxf         CMissile.h: kMissileBSP 801 (the guard's and the UFO's shot)
(The grenade, 820, and the smart missile, 802, are walker/models.js's.)

The walker's converter turns each face to look out of its piece by the piece's middle,
which fails on these: the scout's body is a flat-lidded dish, and the shield, the UFO's
wings, the rotor and the shots' fins are open sheets. So here a piece's faces are wound
alike across the edges they share; a closed piece is then turned to enclose a positive
volume and is one-sided, and an open piece (a sheet, the shield) is turned so its faces
look away from its middle and gets both sides. A face's layer says what it is made of:
  0 marker   (kMarkerColor: Avara puts the level's or the team's colour here)
  1 other    (kOtherMarkerColor: the level's second colour; dark here)
  2 gun      (the guard's barrel)
  3 shot     (the shots' one colour)
"""
import json, sys, pathlib

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "walker"))
from dxf2walker import read  # noqa: E402  (the walker's DXF reader)

PARTS = {
    "guard": "GuardGun",
    "ufo": "superufo",
    "scout": "ScoutCopter",
    "goody": "powerup",
    "plasma": "missile",
    "bolt": "Bolt",
}
KIND = {
    "GuardShield": 0, "GuardGun": 2,
    "ufo.outside": 0, "ufo.inside": 1,
    "ScoutCopter.Body": 0, "ScoutCopter.Blades": 0,
    "power.up": 0, "power": 1,
    "missile2": 3, "Bolt": 3,
}

sub = lambda a, b: [a[i] - b[i] for i in range(3)]
cross = lambda a, b: [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
dot = lambda a, b: sum(a[i] * b[i] for i in range(3))
key = lambda p: tuple(round(x, 3) for x in p)


def normal(pts):
    """The face's normal by Newell's method (any polygon, any winding), not normalised."""
    n = [0.0, 0.0, 0.0]
    for i, p in enumerate(pts):
        q = pts[(i + 1) % len(pts)]
        n[0] += (p[1] - q[1]) * (p[2] + q[2])
        n[1] += (p[2] - q[2]) * (p[0] + q[0])
        n[2] += (p[0] - q[0]) * (p[1] + q[1])
    return n


def polylines(path):
    """[(layer, [[x, y, z], ...])] for every closed 3D POLYLINE: Juri's converter made each a
    polygon (powerup.dxf's two plus-shaped caps)."""
    lines = [l.strip() for l in pathlib.Path(path).read_text(errors="replace").replace("\r\n", "\n").replace("\r", "\n").split("\n")]
    out, cur, v = [], None, None
    for code, val in list(zip(lines[0::2], lines[1::2])) + [("0", "EOF")]:
        if code == "0":
            if v is not None and cur is not None and None not in v:
                cur["v"].append(v)
            v = None
            if val == "POLYLINE":
                cur = {"v": [], "flag": 0, "layer": None}
            elif val == "VERTEX" and cur is not None:
                v = [None, None, None]
            elif val == "SEQEND" and cur is not None:
                if cur["flag"] & 1 and cur["flag"] & 8 and not cur["flag"] & (16 | 64) and len(cur["v"]) >= 3:
                    out.append((cur["layer"], cur["v"]))
                cur = None
            continue
        if cur is None:
            continue
        if v is None and code == "8":
            cur["layer"] = val
        elif v is None and code == "70":
            cur["flag"] = int(val)
        elif v is not None and code in ("10", "20", "30"):
            v[int(code) // 10 - 1] = float(val)
    return out


def triangulate(pts):
    """Ear clipping, for a flat polygon (convex or not) in its own winding: index triples."""
    n = normal(pts)
    ax = max(range(3), key=lambda i: abs(n[i]))
    u, w = [(1, 2), (2, 0), (0, 1)][ax]
    sgn = 1 if n[ax] > 0 else -1
    P = [(p[u], p[w]) for p in pts]
    area = lambda a, b, c: sgn * ((P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]))
    def inside(p, a, b, c):
        return area(a, b, p) >= -1e-12 and area(b, c, p) >= -1e-12 and area(c, a, p) >= -1e-12
    idx, out = list(range(len(pts))), []
    while len(idx) > 3:
        for k in range(len(idx)):
            a, b, c = idx[k - 1], idx[k], idx[(k + 1) % len(idx)]
            if area(a, b, c) <= 1e-12:
                continue
            if any(inside(p, a, b, c) for p in idx if p not in (a, b, c)):
                continue
            out.append((a, b, c))
            idx.pop(k)
            break
        else:
            raise SystemExit("a polygon could not be triangulated")
    out.append(tuple(idx))
    return out


def convert(name, src):
    faces = [(layer, pts) for layer, pts in read(src / f"{name}.dxf") + polylines(src / f"{name}.dxf") if dot(normal(pts), normal(pts)) > 1e-12]
    for layer, _ in faces:
        if layer not in KIND:
            raise SystemExit(f"{name}: unknown layer {layer}")
    # Each face's sides, as corner keys in its winding order.
    sides = lambda pts: [(key(pts[i]), key(pts[(i + 1) % len(pts)])) for i in range(len(pts))]
    users = {}
    for i, (_, pts) in enumerate(faces):
        for a, b in sides(pts):
            users.setdefault(frozenset((a, b)), []).append(i)
    # Wind each piece alike: across a side shared by two faces only, the second runs it
    # the other way. A side shared by three or more (the shots' fins meet on one line)
    # joins nothing.
    flip, piece = [None] * len(faces), [None] * len(faces)
    pieces = []
    for start in range(len(faces)):
        if piece[start] is not None:
            continue
        piece[start], flip[start] = len(pieces), False
        members, todo = [start], [start]
        while todo:
            f = todo.pop()
            pts = faces[f][1][::-1] if flip[f] else faces[f][1]
            for a, b in sides(pts):
                share = users[frozenset((a, b))]
                if len(share) != 2:
                    continue
                g = share[0] if share[1] == f else share[1]
                gp = faces[g][1]
                same = (a, b) in sides(gp)  # g runs the side the same way: g must turn
                if piece[g] is None:
                    piece[g], flip[g] = piece[start], same
                    members.append(g)
                    todo.append(g)
        pieces.append(members)
    tris, kinds, report = [], [], []
    for members in pieces:
        wound = [faces[f][1][::-1] if flip[f] else faces[f][1] for f in members]
        closed = all(len(users[frozenset(s)]) == 2 for pts in wound for s in sides(pts))
        if closed:
            vol = sum(dot(pts[0], cross(pts[j], pts[j + 1])) for pts in wound for j in range(1, len(pts) - 1))
            turn = vol < 0
        else:
            corners = {key(p): p for pts in wound for p in pts}
            mid = [sum(p[a] for p in corners.values()) / len(corners) for a in range(3)]
            out = sum(dot(normal(pts), sub([sum(p[a] for p in pts) / len(pts) for a in range(3)], mid)) for pts in wound)
            turn = out < 0
        report.append("closed" if closed else "open")
        for f, pts in zip(members, wound):
            if turn:
                pts = pts[::-1]
            n = normal(pts)
            if len(pts) == 4 and abs(dot(n, sub(pts[3], pts[0]))) / dot(n, n) ** 0.5 > 1e-3:
                print(f"  {name}: a quad of layer {faces[f][0]} is not flat; split as drawn")
            for side in ([pts] if closed else [pts, pts[::-1]]):
                for t in triangulate(side):
                    tris.append([round(v, 4) for i in t for v in side[i]])
                    kinds.append(KIND[faces[f][0]])
    xs = [t[i] for t in tris for i in (0, 3, 6)]; ys = [t[i] for t in tris for i in (1, 4, 7)]; zs = [t[i] for t in tris for i in (2, 5, 8)]
    print(f"{name}: {len(faces)} faces in {len(pieces)} pieces ({', '.join(report)}), {len(tris)} triangles, x {min(xs):.3f}..{max(xs):.3f} y {min(ys):.3f}..{max(ys):.3f} z {min(zs):.3f}..{max(zs):.3f}")
    return {"src": f"{name}.dxf", "tris": [v for t in tris for v in t], "kinds": kinds}


if __name__ == "__main__":
    src, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
    models = {part: convert(name, src) for part, name in PARTS.items()}
    body = ",\n".join(f"  {part}: {json.dumps(m, separators=(',', ':'))}" for part, m in models.items())
    out.write_text(
        "// Made by dxf2actors.py from Juri Munkki's original Avara DXF models (Avara_C/dxf, MIT; see\n"
        "// NOTICES.md): don't edit. Each part: `tris`, 9 numbers a triangle, wound to look outward\n"
        "// (a sheet has both sides), in Avara's own units (metres) and axes (x across, y up, z\n"
        "// forward); `kinds`, one a triangle: 0 marker (the team's or item's colour), 1 the other\n"
        "// marker colour, 2 gun metal, 3 a shot's colour.\n"
        f"export const ACTOR_MODELS = {{\n{body},\n}};\n"
    )
