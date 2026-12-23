"""ESPlants hub enclosure: button hole test print.

A flat 50 x 28 mm plate, as thick as the soil cap (3 mm), with one hole per size
in SIZES and the size raised beside it. Writes the 3MF without Fusion:

    python hardware/enclosure/build_button_test.py
"""
import math
import os
import zipfile
from collections import Counter

SIZES = ["12.2", "12.4"]
CELL_W, DEPTH, THICK = 25.0, 28.0, 3.0   # one cell per hole
HOLE_Y = 17.0                            # leaves room for the button's nut above the labels
LABEL_Y, LABEL_H, LABEL_RAISE = 1.5, 4.0, 0.6
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "print", "esplants_hub_button_test.3mf")

# seven-segment digits: a top, b/c right, d bottom, e/f left, g middle
SEGMENTS = {"0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc", "5": "afgcd",
            "6": "afgedc", "7": "abc", "8": "abcdefg", "9": "abcdfg"}

tris = []


def quad(a, b, c, d):
    tris.extend([(a, b, c), (a, c, d)])


def cell(x0, d, first, last):
    """A CELL_W wide piece of the plate around one hole; neighbors share their edge points."""
    cx, r = x0 + CELL_W / 2, d / 2
    corners = [math.atan2(y - HOLE_Y, x) for x in (-CELL_W / 2, CELL_W / 2) for y in (0, DEPTH)]
    angles = sorted([2 * math.pi * i / 96 - math.pi for i in range(96)] + corners)
    ring = []
    for a in angles:
        c, s = math.cos(a), math.sin(a)
        reach = min((CELL_W / 2) / abs(c) if abs(c) > 1e-9 else 1e9,
                    ((DEPTH - HOLE_Y) if s > 0 else HOLE_Y) / abs(s) if abs(s) > 1e-9 else 1e9)
        ring.append(((cx + r * c, HOLE_Y + r * s), (cx + reach * c, HOLE_Y + reach * s)))
    for i, (in0, out0) in enumerate(ring):
        in1, out1 = ring[(i + 1) % len(ring)]
        lo, hi = (lambda p: (*p, 0.0)), (lambda p: (*p, THICK))
        quad(hi(in0), hi(out0), hi(out1), hi(in1))
        quad(lo(in0), lo(in1), lo(out1), lo(out0))
        quad(lo(in1), lo(in0), hi(in0), hi(in1))
        shared = [abs(out0[0] - x) < 1e-6 and abs(out1[0] - x) < 1e-6 for x in (x0, x0 + CELL_W)]
        if (shared[0] and not first) or (shared[1] and not last):
            continue  # inside the plate, where two cells meet
        quad(lo(out0), lo(out1), hi(out1), hi(out0))


def box(x0, y0, x1, y1):
    """Raised label stroke, sunk 0.2 mm into the plate so the slicer merges them."""
    z0, z1 = THICK - 0.2, THICK + LABEL_RAISE
    b = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)]
    t = [(x, y, z1) for x, y, _ in b]
    quad(*t)
    quad(*reversed(b))
    for i in range(4):
        j = (i + 1) % 4
        quad(b[i], b[j], t[j], t[i])


def label(cx, text):
    w, s, gap = 2.4, 0.8, 1.0   # digit width, stroke, space
    widths = [s if ch == "." else w for ch in text]
    x, h, mid = cx - (sum(widths) + gap * (len(text) - 1)) / 2, LABEL_H, LABEL_H / 2
    for ch, cw in zip(text, widths):
        if ch == ".":
            box(x, LABEL_Y, x + s, LABEL_Y + s)
        for seg in SEGMENTS.get(ch, ""):
            u0, v0, u1, v1 = {"a": (0, h - s, w, h), "d": (0, 0, w, s), "g": (0, mid - s / 2, w, mid + s / 2),
                              "f": (0, mid, s, h), "e": (0, 0, s, mid), "b": (w - s, mid, w, h),
                              "c": (w - s, 0, w, mid)}[seg]
            box(x + u0, LABEL_Y + v0, x + u1, LABEL_Y + v1)
        x += cw + gap


def main():
    for i, size in enumerate(SIZES):
        cell(i * CELL_W, float(size), i == 0, i == len(SIZES) - 1)
    points = lambda ts: [[tuple(round(v, 5) + 0.0 for v in p) for p in t] for t in ts]
    # closed plate, facing outward: every edge is used once in each direction, and the volume is right
    plate = points(tris)
    edges = Counter((t[i], t[(i + 1) % 3]) for t in plate for i in range(3))
    assert all(n == 1 and edges[b, a] == 1 for (a, b), n in edges.items()), "the plate has gaps"
    volume = sum(a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0])
                 + a[2] * (b[0] * c[1] - b[1] * c[0]) for a, b, c in plate) / 6
    want = THICK * sum(CELL_W * DEPTH - math.pi * float(s) ** 2 / 4 for s in SIZES)
    assert abs(volume - want) < want * 0.001, (volume, want)

    for i, size in enumerate(SIZES):
        label((i + 0.5) * CELL_W, size)
    index, faces = {}, []
    for t in points(tris):
        faces.append([index.setdefault(p, len(index)) for p in t])
    model = ('<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" '
             'xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n<resources>\n'
             '<object id="1" type="model" name="Button test"><mesh><vertices>\n%s\n</vertices><triangles>\n%s\n'
             '</triangles></mesh></object>\n</resources>\n<build><item objectid="1"/></build>\n</model>\n') % (
        "\n".join('<vertex x="%.5f" y="%.5f" z="%.5f"/>' % p for p in index),
        "\n".join('<triangle v1="%d" v2="%d" v3="%d"/>' % tuple(f) for f in faces))
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>')
        z.writestr("_rels/.rels", '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>')
        z.writestr("3D/3dmodel.model", model)
    print("wrote", OUT, "holes", SIZES)


if __name__ == "__main__":
    main()
