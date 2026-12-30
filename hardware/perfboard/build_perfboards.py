"""Draws the hub's two perfboards hole by hole: header_board.svg and main_board.svg.

    python hardware/perfboard/build_perfboards.py

Pins come from docs/esplants/PLAN.md, positions from hardware/enclosure/build_enclosure.py.
Before drawing, every link is traced from hole to hole and compared with NETS, so a
short or a missing link stops the script.

Holes are (column, row) on a 2.54 mm grid, counted from the top left of the component side.
"""
from pathlib import Path

OUT = Path(__file__).parent
COLOR = {"3V3": "#d23b3b", "GND": "#2b3330", "SIG": "#c98a00", "S0": "#2f6fd6", "S1": "#2f6fd6",
         "S2": "#2f6fd6", "S3": "#2f6fd6", "SDA": "#16855a", "SCL": "#8a4fd1", "BTN": "#d6407f"}
PROBE = "#c98a00"

# A link is (net, side, [holes], insulated). Bare links touch every hole they pass;
# insulated ones connect only at their two ends.

# ---------------------------------------------------------------- header board
C_COL = {n: 4 + n for n in range(16)}                        # mux C0 at the left (its GND end), C15 at the right (SIG end)
MUX = dict(zip(["SIG", "S3", "S2", "S1", "S0", "EN", "VCC", "GND"], range(15, 7, -1)))  # row 7
header = {
    "name": "Header board", "file": "header_board.svg", "cols": 22, "rows": 8, "w": 58, "h": 21,
    "pitch": 44, "post": 8, "holes_d": 3.2, "screw": "M3", "drill": [(29 + i * 10.5 * 2.54, 10.5 + j * 2.5 * 2.54) for i in (-1, 1) for j in (-1, 1)],  # columns 1 and 22, rows 2 and 7
    "links": [("C%d" % n, "top", [(c, 3), (c, 2)], False) for n, c in C_COL.items()] + [
        ("C%d" % n, "bottom", [(c, 2), (c, 1)], False) for n, c in C_COL.items()] + [
        # the 3V3 bus runs one hole past the channels at both ends, then one more underneath to a
        # header pin facing the mux side: 3V3 comes in at one end and leaves at the other for the mux
        ("3V3", "top", [(3, 4), (20, 4)], False),
        ("3V3", "bottom", [(20, 4), (21, 4)], False),
        ("3V3", "bottom", [(3, 4), (2, 4)], False),
        ("GND", "top", [(4, 5), (19, 5)], False),
        ("GND", "top", [(8, 5), (8, 6)], False),
        ("GND", "top", [(10, 5), (10, 6)], False),
        ("GND", "top", [(17, 5), (17, 6)], False),
        ("SIG", "bottom", [(15, 6), (16, 6)], False),
    ] + [({"EN": "GND", "VCC": "3V3"}.get(p, p), "bottom",
          [(c, 6 if p in ("SIG", "EN", "GND") else 7), (c, 7 if p == "EN" else 8)], False) for p, c in MUX.items()] + [
        ("3V3", "top", [(2, 4), (9, 8)], True),    # plug-in jumper, header to header, to the mux's VCC
    ],
    "nets": dict({"C%d" % n: [(c, 1), (c, 2), (c, 3)] for n, c in C_COL.items()}, **{
        "3V3": [(c, 4) for c in C_COL.values()] + [(2, 4), (21, 4), (MUX["VCC"], 7), (MUX["VCC"], 8)],
        "GND": [(c, 5) for c in C_COL.values()] + [(MUX["GND"], 7), (MUX["EN"], 7), (MUX["GND"], 8), (17, 6)],
        "SIG": [(MUX["SIG"], 7), (MUX["SIG"], 8), (16, 6)],
        **{p: [(MUX[p], 7), (MUX[p], 8)] for p in ("S0", "S1", "S2", "S3")}}),
    # wires to the main board: hole, number
    "wires": [(net, (21, 4) if p == "VCC" else (MUX[p], 8), n) for n, (net, p) in enumerate(
        (("3V3", "VCC"), ("GND", "GND"), ("SIG", "SIG"), ("S0", "S0"), ("S1", "S1"), ("S2", "S2"), ("S3", "S3")), 1)],
}

# ---------------------------------------------------------------- main board
LEFT = ["3V3", "EN", "36", "39", "34", "35", "32", "33", "25", "26", "27", "14", "12", "GND", "13", "9", "10", "11", "5V"]
RIGHT = ["GND", "23", "22", "TX", "RX", "21", "GND", "19", "18", "5", "17", "16", "4", "0", "2", "15", "8", "7", "6"]
ESP_TOP, EL, ER = 6, 5, 14                                    # first pin's row, left and right pin columns
L = {p: ESP_TOP + i for i, p in enumerate(LEFT)}
R = {"22": 8, "21": 11, "GND": 12}
assert all(RIGHT[r - ESP_TOP] == p for p, r in R.items())
PAD, GBUS = EL - 1, EL - 2                                    # wire holes and the ground bus, left of the ESP32
BUS = {"GND": 15, "SDA": 16, "SCL": 17, "3V3": 18}
DEV = [("OLED", 14), ("VEML7700 (light)", 16), ("SHT31 (temp/RH)", 18)]
LAST = DEV[-1][1]
OUTS = {"SIG": "34", "BTN": "33", "S0": "25", "S1": "26", "S2": "27", "S3": "14"}
main = {
    "name": "Main board", "file": "main_board.svg", "cols": 18, "rows": 24, "w": 50, "h": 70,
    "pitch": 30, "post": 5, "holes_d": 2, "screw": "M2", "drill": [(2, 2), (48, 2), (2, 68), (48, 68)],
    "links": [
        ("3V3", "bottom", [(PAD, L["3V3"]), (EL, L["3V3"]), (EL, 2), (BUS["3V3"], 2), (BUS["3V3"], LAST)], False),
        ("GND", "bottom", [(EL, 1), (GBUS, 1), (GBUS, L["GND"]), (EL, L["GND"])], False),
        ("SCL", "bottom", [(ER, R["22"]), (BUS["SCL"], R["22"]), (BUS["SCL"], LAST)], False),
        ("SDA", "bottom", [(ER, R["21"]), (BUS["SDA"], R["21"]), (BUS["SDA"], LAST)], False),
        ("GND2", "bottom", [(ER, R["GND"]), (BUS["GND"], R["GND"]), (BUS["GND"], LAST)], False),
    ] + [(net, "bottom", [(EL, L[p]), (PAD, L[p])], False) for net, p in OUTS.items()],
    # GND2 is ground too: the ESP32 board joins its own GND pins
    "nets": dict({net: [(EL, L[p]), (PAD, L[p])] for net, p in OUTS.items()}, **{
        "3V3": [(EL, L["3V3"]), (PAD, L["3V3"]), (EL, 2)] + [(BUS["3V3"], r) for _, r in DEV],
        "GND": [(EL, L["GND"]), (PAD, L["GND"]), (EL, 1), (GBUS, L["33"])],
        "GND2": [(ER, R["GND"])] + [(BUS["GND"], r) for _, r in DEV],
        "SDA": [(ER, R["21"])] + [(BUS["SDA"], r) for _, r in DEV],
        "SCL": [(ER, R["22"])] + [(BUS["SCL"], r) for _, r in DEV],
        # ESP32 pins with nothing on them: a link touching one is a mistake
        **{"unused " + side + p: [(c, ESP_TOP + i)] for side, c, names, used in
           (("L", EL, LEFT, {"3V3", "GND", *OUTS.values()}), ("R", ER, RIGHT, set()))
           for i, p in enumerate(names) if (p not in used if side == "L" else ESP_TOP + i not in R.values())}}),
    "wires": [("3V3", (PAD, L["3V3"]), 1), ("GND", (PAD, L["GND"]), 2)] +
             [(net, (PAD, L[OUTS[net]]), n) for n, net in enumerate(("SIG", "S0", "S1", "S2", "S3"), 3)],
}


# ---------------------------------------------------------------- check
def holes_on(path):
    out = [path[0]]
    for (c0, r0), (c1, r1) in zip(path, path[1:]):
        assert c0 == c1 or r0 == r1, "links run along rows or columns"
        n = max(abs(c1 - c0), abs(r1 - r0))
        out += [(c0 + (c1 - c0) * i // n, r0 + (r1 - r0) * i // n) for i in range(1, n + 1)]
    return out


def mm(b, hole):
    """Hole center from the board's top left corner; the grid is centered on the board."""
    return (b["w"] / 2 + (hole[0] - (b["cols"] + 1) / 2) * 2.54, b["h"] / 2 + (hole[1] - (b["rows"] + 1) / 2) * 2.54)


def check(b):
    parent = {}

    def find(a):
        parent.setdefault(a, a)
        while parent[a] != a:
            a = parent[a]
        return a
    pins = [(h, net) for net, hs in b["nets"].items() for h in hs]
    assert len({h for h, _ in pins}) == len(pins), "a hole is in two nets"
    used = {h for h, _ in pins}
    for net, _, path, insulated in b["links"]:
        hs = [path[0], path[-1]] if insulated else holes_on(path)
        used.update(hs)
        for h in hs[1:]:
            parent[find(h)] = find(hs[0])
    group = {}
    for h, net in pins:
        assert group.setdefault(find(h), net) == net, "%s: %s shorted to %s at %s" % (b["name"], net, group[find(h)], h)
    for net, hs in b["nets"].items():
        assert len({find(h) for h in hs}) == 1, "%s: %s is not fully connected" % (b["name"], net)
    for net, _, path, _ in b["links"]:
        assert group.get(find(path[0])) == net, "%s: link %s %s is on the wrong net" % (b["name"], net, path)
    for h in used:                                            # printed posts under the mounting holes
        x, y = mm(b, h)
        for dx, dy in b["drill"]:
            assert ((x - dx) ** 2 + (y - dy) ** 2) ** 0.5 > b["post"] / 2 + 0.9, "%s: hole %s sits on a post" % (b["name"], h)


# ---------------------------------------------------------------- drawing
class View:
    def __init__(self, b, x, y, mirror):
        self.b, self.x, self.y, self.mirror, self.k = b, x, y, mirror, b["pitch"] / 2.54
        self.o = []

    def mmxy(self, x, y):
        return self.x + (self.b["w"] - x if self.mirror else x) * self.k, self.y + y * self.k

    def at(self, hole):
        return self.mmxy(*mm(self.b, hole))

    def text(self, x, y, s, size=13, anchor="middle", fill="#1b2420", weight=400, rot=None):
        t = ' transform="rotate(%d %.1f %.1f)"' % (rot, x, y) if rot else ""
        self.o.append('<text x="%.1f" y="%.1f" font-size="%g" text-anchor="%s" fill="%s" font-weight="%d" '
                      'dominant-baseline="central"%s>%s</text>' % (x, y, size, anchor, fill, weight, t, s))

    def box(self, h0, h1, pad, fill, stroke="#5d6b63", dash="", op=1):
        (x0, y0), (x1, y1) = self.at(h0), self.at(h1)
        x0, x1 = min(x0, x1) - pad, max(x0, x1) + pad
        self.o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="4" fill="%s" stroke="%s" '
                      'stroke-dasharray="%s" fill-opacity="%g"/>' % (x0, y0 - pad, x1 - x0, y1 - y0 + 2 * pad, fill, stroke, dash, op))

    def board(self):
        b, p = self.b, self.b["pitch"]
        self.o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="5" fill="#eef3ee" stroke="#1b2420" stroke-width="2"/>'
                      % (self.x, self.y, b["w"] * self.k, b["h"] * self.k))
        for c in range(1, b["cols"] + 1):
            for r in range(1, b["rows"] + 1):
                self.o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#fff" stroke="#b9c6bd"/>' % (*self.at((c, r)), p * .13))
            self.text(self.at((c, 1))[0], self.y - 12, c, 11, fill="#5d6b63")
        for r in range(1, b["rows"] + 1):
            self.text(self.x - 14, self.at((1, r))[1], r, 11, fill="#5d6b63")
        for d in b["drill"]:
            x, y = self.mmxy(*d)
            self.o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#fff" stroke="#1b2420" stroke-width="1.5"/>' % (x, y, b["holes_d"] / 2 * self.k))
            self.text(x, y, b["screw"], 11)

    def link(self, net, side, path, _insulated):
        color = COLOR.get(net[:3], PROBE)
        pts = " ".join("%.1f,%.1f" % self.at(h) for h in path)
        dash = ' stroke-dasharray="7 5"' if side == "bottom" and not self.mirror else ""
        self.o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="%d" stroke-linejoin="round" stroke-linecap="round"%s/>'
                      % (pts, color, 5, dash))

    def pin(self, hole, color="#fff"):
        x, y = self.at(hole)
        s = self.b["pitch"] * .17
        self.o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" stroke="#1b2420" stroke-width="1.3"/>' % (x - s, y - s, 2 * s, 2 * s, color))

    def jumper(self, net, h0, h1):
        """A loose cable with a plug at each end, sagging past the board's edge so it doesn't read as a soldered link."""
        pts = "M%.1f,%.1f C%.1f,%.1f %.1f,%.1f %.1f,%.1f" % (
            *self.at(h0), *self.at((h0[0], h1[1] + 1.2)), *self.at((h1[0] - 1.4, h1[1] + 1.6)), *self.at(h1))
        for color, width in (("#1b2420", 9), (COLOR[net], 6), ("#f3b1b1", 1.5)):
            self.o.append('<path d="%s" fill="none" stroke="%s" stroke-width="%g"/>' % (pts, color, width))
        for x, y in (self.at(h0), self.at(h1)):
            self.o.append('<rect x="%.1f" y="%.1f" width="24" height="24" rx="4" fill="#1b2420"/>' % (x - 12, y - 12))
            self.o.append('<rect x="%.1f" y="%.1f" width="8" height="8" fill="%s"/>' % (x - 4, y - 4, COLOR[net]))

    def wire(self, net, hole, n):
        x, y = self.at(hole)
        self.o.append('<circle cx="%.1f" cy="%.1f" r="10" fill="%s" stroke="#fff" stroke-width="1.5"/>' % (x, y, COLOR[net]))
        self.text(x, y, n, 13, fill="#fff", weight=700)


def svg(name, w, h, title, sub, views, notes):
    o = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d" font-family="Segoe UI, Arial, sans-serif">' % (w, h, w, h),
         '<rect width="100%" height="100%" fill="#fff"/>']
    t = View(main, 0, 0, False)
    t.text(40, 36, title, 24, "start", weight=700)
    t.text(40, 64, sub, 14, "start", "#5d6b63")
    for x, y, size, weight, color, s in notes:
        t.text(x, y, s, size, "start", color, weight)
    for v in [t] + views:
        o += v.o
    (OUT / name).write_text("\n".join(o + ["</svg>"]), encoding="utf-8")


def key(x, y):
    """Legend, as a tiny view of its own."""
    v = View(main, 0, 0, False)
    for i, (dash, s) in enumerate([("", "link on the side you are looking at"), ("7 5", "link on the underside, seen through the board")]):
        v.o.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="#1b2420" stroke-width="5" stroke-dasharray="%s"/>' % (x, y + 24 * i, x + 40, y + 24 * i, dash))
        v.text(x + 52, y + 24 * i, s, 13, "start")
    v.wire("SIG", (1, 1), 3)
    v.o = v.o[:-2]
    v.o.append('<circle cx="%d" cy="%d" r="10" fill="#5d6b63"/>' % (x + 20, y + 50))
    v.text(x + 20, y + 50, "n", 13, fill="#fff", weight=700)
    v.text(x + 52, y + 50, "wire to the other board: same number on both", 13, "start")
    return v


def lines(x, y, rows, size=14, gap=23):
    out = []
    for s in rows:
        head = s.startswith("#")
        out.append((x, y, size + 1 if head else size, 700 if head else 400, "#1b2420", s.lstrip("# ")))
        y += gap
    return out


def draw_header():
    b = header
    views = []
    for y, mirror in ((190, False), (725, True)):
        v = View(b, 70, y, mirror)
        v.board()
        v.text(70, y - 64, "Underside (board flipped left to right)" if mirror else "Mux side (in the pot it stands the other way up: row 8 at the top)", 17, "start", weight=700)
        if mirror:
            v.box((4, 3), (19, 5), 20, "#d9e1db")
            v.text(*[(p + q) / 2 for p, q in zip(v.at((11, 4)), v.at((12, 4)))], "3 x 16 probe pins, pointing at you", 15)
        else:
            v.box((4, 1), (19, 7), 20, "none", "#2f6fd6", "3 4")
            v.box((4, 1), (19, 1), 17, "#dfe8f7")
            v.box((8, 7), (15, 7), 17, "#dfe8f7")
        for ln in b["links"]:
            if not ln[3] and (not mirror or ln[1] == "bottom"):
                v.link(*ln)
        for n, c in C_COL.items():
            v.pin((c, 1))
            if not mirror:
                for r, col in ((3, PROBE), (4, COLOR["3V3"]), (5, COLOR["GND"])):
                    v.pin((c, r), col)
            x = v.at((c, 1))[0]
            v.text(x, y - 32, "C%d" % n, 13, weight=600)
        for p, c in MUX.items():
            v.pin((c, 7))
            v.text(v.at((c, 7))[0], y + b["h"] * v.k + 18, p, 13, weight=600)
        if not mirror:
            v.jumper("3V3", (2, 4), (9, 8))
            v.text(v.at((4, 8))[0], y + b["h"] * v.k + 24, "plug-in jumper cable, not soldered", 12, fill=COLOR["3V3"], weight=700)
            v.text(v.at((2, 3))[0], v.at((2, 3))[1] + 12, "3V3 out", 12, fill=COLOR["3V3"], weight=700)
            v.text(v.at((22, 3))[0], v.at((22, 3))[1] + 12, "3V3 in", 12, fill=COLOR["3V3"], weight=700)
            for r, s in ((3, "signal"), (5, "GND")):
                v.text(v.at((20, r))[0] - 12, v.at((20, r))[1], s, 13, "start", PROBE if r == 3 else COLOR[s], 700)
            (x0, y0), (x1, _) = v.at((16, 6)), v.at((17, 6))
            v.o.append('<ellipse cx="%.1f" cy="%.1f" rx="30" ry="11" fill="#f1c453" stroke="#1b2420"/>' % ((x0 + x1) / 2, y0))
            v.text((x0 + x1) / 2, y0, "100 nF", 12)
            v.text(v.x + b["w"] * v.k / 2, y + b["h"] * v.k + 38, "blue dotted outline: the mux board, on 1 x 16 and 1 x 8 female sockets", 13, fill="#2f6fd6")
        else:
            v.pin((16, 6)); v.pin((17, 6)); v.pin((2, 4)); v.pin((21, 4)); v.pin((9, 8))
        for w in b["wires"]:
            v.wire(*w)
        views.append(v)
    X = 1130
    notes = lines(X, 130, [
        "# Wires to the main board", "1: 3V3", "2: GND", "3: SIG (GPIO34)", "4: S0 (GPIO25)", "5: S1 (GPIO26)", "6: S2 (GPIO27)", "7: S3 (GPIO14)",
        "", "# Probes", "Probe 1 = C0 (left) to probe 16 = C15 (right).", "Each probe is one column: signal, 3V3, GND.",
        "", "# Drill first (3.2 mm)", "Enlarge four of the board's own holes: columns 1 and 22,", "rows 2 and 7. Do it before cutting the short ends off.",
        "", "# Solder in this order", "1. Probe pins from below, soldered on top.",
        "2. Bare bus wires on top: row 4 (3V3) from column 3 to 20,", "    row 5 (GND) from column 4 to 19.", "    3V3 ends: down the hole, then one hole further out", "    underneath, to a header pin facing the mux side.",
        "3. 16 short bare wires, one per channel: solder to the", "    row 3 pin on top, then down through the row 2 hole.",
        "4. Top links from GND to row 6.",
        "5. 100 nF capacitor, lying flat.", "6. Sockets from the top, soldered underneath. Bend each", "    row 2 wire over to its row 1 socket pin and solder it.",
        "7. The links underneath, rows 6 to 8.",
        "8. The wires to the main board: 3V3 on the \"in\" header,", "    the other six in row 8.", "9. A header pin at the mux's VCC (column 9, row 8), facing", "    the mux side. A plug-in jumper joins it to \"3V3 out\".",
        "", "All four screws are clear of the mux."])
    svg(b["file"], 1560, 1180, "Header board: 58 x 21 mm, 22 x 8 holes", "Stands on edge at the back of the pot. Mux to the front, probe pins out the back.", views + [key(X, 975)], notes)


def draw_main():
    b = main
    views = []
    for x, mirror in ((130, False), (910, True)):
        y = 170
        v = View(b, x, y, mirror)
        v.board()
        v.text(x, y - 46, "Underside (board flipped left to right)" if mirror else "Component side, seen from above, front of the pot at the top", 17, "start", weight=700)
        if not mirror:
            v.box((EL, 4), (ER, 25), 14, "none", "#2f6fd6", "3 4")
            v.box((EL, 6), (EL, 24), 12, "#dfe8f7")
            v.box((ER, 6), (ER, 24), 12, "#dfe8f7")
            v.text(v.x + b["w"] / 2 * v.k, v.at((9, 5))[1], "antenna end", 13, fill="#2f6fd6")
            v.text(v.x + b["w"] / 2 * v.k, v.at((9, 14))[1], "ESP32 DevKit (38-pin)", 16, fill="#2f6fd6", weight=700)
            v.text(v.x + b["w"] / 2 * v.k, v.at((9, 15))[1], "on two 1 x 19 female sockets", 13, fill="#2f6fd6")
            v.text(v.x + b["w"] / 2 * v.k, v.at((9, 24))[1], "USB end", 13, fill="#2f6fd6")
        for ln in b["links"]:
            v.link(*ln)
        for names, c, d in ((LEFT, EL, 1), (RIGHT, ER, -1)):
            for i, p in enumerate(names):
                h = (c, ESP_TOP + i)
                v.pin(h)
                live = any(h in hs for net, hs in b["nets"].items() if not net.startswith("unused"))
                side = d * (-1 if mirror else 1)
                v.text(v.at(h)[0] + side * 16, v.at(h)[1], p, 12, "start" if side > 0 else "end", "#1b2420" if live else "#97a69d", 700 if live else 400)
        # 100 uF, lying flat along the top edge, clear of the ESP32 and the wake button's lugs
        if not mirror:
            (xa, ya), (_, yb) = v.at((EL, 1)), v.at((EL, 2))
            v.o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="5" fill="#cfd8e6" stroke="#1b2420"/>'
                       % (xa + 12, (ya + yb) / 2 - 37, 11 * v.k, 74))
            v.text(xa + 12 + 5.5 * v.k, (ya + yb) / 2, "100 &#181;F", 13, weight=700)
            v.text(xa + 24, ya, "&#8722;", 18, weight=700)
            v.text(xa + 24, yb, "+", 18, weight=700)
        for h in ((EL, 1), (EL, 2)):
            v.pin(h)
        for name, r in DEV:
            if not mirror:
                v.box((BUS["GND"], r), (BUS["3V3"], r), 12, "#f3ead2", op=.75)
            for c in BUS.values():
                v.pin((c, r), COLOR[next(n for n, k in BUS.items() if k == c)])
            if not mirror:
                v.text(v.x + b["w"] * v.k + 12, v.at((1, r))[1], name, 13, "start", weight=600)
        for n, c in BUS.items():
            v.text(v.at((c, LAST + 1))[0], v.at((c, LAST + 1))[1] + 12, n, 12, "middle", COLOR[n], 700, 90)
        for h, col in (((PAD, L["33"]), COLOR["BTN"]), ((GBUS, L["33"]), COLOR["GND"])):
            v.pin(h, col)
        if not mirror:
            v.text(v.x - 28, v.at((1, L["33"]))[1], "Wake", 13, "end", COLOR["BTN"], 700)
            v.text(v.x - 28, v.at((1, L["33"]))[1] + 17, "button", 13, "end", COLOR["BTN"], 700)
        for w in b["wires"]:
            v.wire(*w)
        views.append(v)
    notes = lines(60, 1060, [
        "# Wires to the header board", "1: 3V3,  2: GND,  3: SIG (GPIO34)", "4: S0 (GPIO25),  5: S1 (GPIO26)", "6: S2 (GPIO27),  7: S3 (GPIO14)",
        "", "# Wake button", "One lug to column %d, row %d (GPIO33), the other" % (PAD, L["33"]), "to column %d, row %d (GND). Either way round." % (GBUS, L["33"])])
    notes += lines(520, 1060, [
        "# I2C junction (right side)", "One row per device, left to right: GND, SDA, SCL, 3V3.", "Match wires to the names printed on each sensor and",
        "the OLED, not to the pin order: theirs differs.", "3V3 goes to VIN on the sensors, VCC on the OLED.", "SDA = GPIO21, SCL = GPIO22."])
    notes += lines(910, 1060, [
        "# Before soldering", "Check your ESP32's labels against this pin order,", "and that its two pin rows are 9 holes (22.9 mm) apart.",
        "No cutting or drilling: M2 x 4 screws in its own holes.", "Keep the GND bus off the ESP32 pins beside it.", "All links are underneath; none of them cross.", "The left and right GND join inside the ESP32 board."])
    svg(b["file"], 1660, 1270, "Main board: 50 x 70 mm, 18 x 24 holes", "Lies flat above the header board, USB end to the back.", views + [key(1290, 1060)], notes)


for board in (header, main):
    check(board)
draw_header()
draw_main()
print("ok: no shorts, nothing unconnected")
