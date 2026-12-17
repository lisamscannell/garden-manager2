"""Turn the 3MF files Fusion exports into print orientation.

Fusion writes the model's own coordinates (Y up), but slicers treat Z as up. This
rotates each part onto the face it should print on, centers it, and sets it on
the bed (lowest point at z = 0). Run after exporting:

    python hardware/enclosure/orient_3mf.py
"""
import os
import re
import sys
import zipfile

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "print")

# model (x, y, z) -> print (x, y, z)
UPRIGHT = lambda x, y, z: (x, -z, y)        # model +Y becomes up: pot and saucer stand on their bottoms
TOP_DOWN = lambda x, y, z: (x, z, -y)       # model -Y becomes up: soil cap lies on its top face
FLAT = lambda x, y, z: (x, y, z)            # model +Z is already up: back plate on its outer face, clamp on its back

PARTS = {
    "esplants_hub_pot.3mf": UPRIGHT,
    "esplants_hub_saucer.3mf": UPRIGHT,
    "esplants_hub_soil_cap.3mf": TOP_DOWN,
    "esplants_hub_back_plate.3mf": FLAT,
    "esplants_hub_cable_clamp.3mf": FLAT,
    "esplants_hub_oled_frame.3mf": FLAT,        # OLED test frame: front face down
}

VERTEX = re.compile(r'<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"\s*/>')


def orient(path, fn):
    with zipfile.ZipFile(path) as z:
        files = {n: z.read(n) for n in z.namelist()}
    model = [n for n in files if n.endswith(".model")][0]
    xml = files[model].decode("utf8")
    pts = [fn(*map(float, m.groups())) for m in VERTEX.finditer(xml)]
    lo = [min(p[i] for p in pts) for i in range(3)]
    hi = [max(p[i] for p in pts) for i in range(3)]
    shift = (-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])
    it = iter(pts)

    def sub(_m):
        p = next(it)
        return '<vertex x="%.6f" y="%.6f" z="%.6f"/>' % tuple(p[i] + shift[i] for i in range(3))

    files[model] = VERTEX.sub(sub, xml).encode("utf8")
    tmp = path + ".tmp"
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as z:
        for n, data in files.items():
            z.writestr(n, data)
    os.replace(tmp, path)
    size = [hi[i] - lo[i] for i in range(3)]
    return size


def main():
    for name, fn in PARTS.items():
        path = os.path.join(HERE, name)
        if not os.path.exists(path):
            print("missing", name)
            continue
        with zipfile.ZipFile(path) as z:
            xml = z.read([n for n in z.namelist() if n.endswith(".model")][0]).decode("utf8")
        if "oriented-for-print" in xml:
            print(name, "already oriented")
            continue
        size = orient(path, fn)
        # mark the file so a second run doesn't rotate it again
        with zipfile.ZipFile(path) as z:
            files = {n: z.read(n) for n in z.namelist()}
        model = [n for n in files if n.endswith(".model")][0]
        xml = files[model].decode("utf8").replace("<resources>", '<metadata name="Description">oriented-for-print</metadata>\n<resources>', 1)
        files[model] = xml.encode("utf8")
        with zipfile.ZipFile(path + ".tmp", "w", zipfile.ZIP_DEFLATED) as z:
            for n, data in files.items():
                z.writestr(n, data)
        os.replace(path + ".tmp", path)
        print("%-30s %6.1f x %6.1f x %6.1f mm (x, y, height)" % (name, *size))


if __name__ == "__main__":
    sys.exit(main())
