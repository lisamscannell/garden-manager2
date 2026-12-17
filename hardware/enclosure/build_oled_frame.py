"""ESPlants hub enclosure: OLED test-fit frame.

A small part that holds only the 0.96 in SSD1306 board, for quick printing and
iterating on the display mount before it goes back into the pot. The layout
follows a 1.3 in frame found online: the glass can't sit in a closed pocket,
because the ribbon cable and the header pins sit just above and below it, so
behind a thin front plate there is one shallow recess shaped like a plus sign:
  - a band the full width of the board pocket, where the glass sits;
  - a slot from that band to the top and bottom edges, for the ribbon and pins;
  - what is left are four corner pads the board rests on, with M2 pilots at the
    board's holes (the hole layout is the one confirmed in build_enclosure.py).

Origin: the board center on the frame's front face. X across, Y up, +Z toward
the back, so the frame prints as modeled: front face down, no supports.

Run inside Fusion like build_enclosure.py (it borrows that script's sketch
helpers); it opens a new design. Every size is a user parameter, so iterate
with Modify > Change Parameters.
"""
import os, sys
import adsk.core, adsk.fusion

HERE = (os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals()
        else r"C:\Users\xande\Documents\Code\ESPlants\hardware\enclosure")
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import build_enclosure as be

VI = be.VI
neg = be.neg

PARAMS = [
    # the board (confirmed in build_enclosure.py)
    ("pcb_w", "27.3 mm", "OLED board width (confirmed)"),
    ("pcb_h", "27.8 mm", "OLED board height (confirmed)"),
    ("pcb_t", "1.6 mm", "OLED board thickness"),
    ("hole_px", "23.3 mm", "Board hole spacing across (confirmed)"),
    ("hole_py", "23.8 mm", "Board hole spacing up (confirmed)"),
    # the glass and what it shows (standard 0.96 in panel; measure)
    ("glass_h", "19.26 mm", "Glass height (standard panel; not measured)"),
    ("glass_top_gap", "4 mm", "Board's top (pin) edge to the top of the glass (measured)"),
    ("glass_dy", "pcb_h / 2 - glass_top_gap - glass_h / 2", "Glass center above the board center"),
    ("va_w", "23.74 mm", "Viewing area width"),
    ("va_h", "12.86 mm", "Viewing area height"),
    ("va_dy", "2 mm", "Viewing area center above the glass center (set from the first test print)"),
    # the frame
    ("pcb_clear", "0.3 mm", "Board pocket clearance, per side"),
    ("frame_wall", "2.0 mm", "Wall around the board pocket"),
    ("frame_plate", "1.0 mm", "Front plate in front of the glass"),
    ("relief_depth", "1.8 mm", "Glass band and ribbon/pin slots behind the plate (= pad height; a little under the glass stack so the glass sits flush)"),
    ("pin_slot_extra", "0.5 mm", "Pin slot (top) cut this much further into the front plate"),
    ("glass_slack", "0.5 mm", "Glass band room above and below the glass, per side"),
    ("slot_w", "14 mm", "Ribbon and pin slot width, top and bottom"),
    ("win_margin", "0.4 mm", "Window margin around the viewing area, per side"),
    ("frame_back", "1.0 mm", "Wall left standing behind the board's back face"),
    ("pilot_d", "1.6 mm", "M2 self-tapping pilot (m2_pilot_d in the enclosure)"),
    ("corner_r", "2 mm", "Outer corner radius"),
]

PW2 = "(pcb_w / 2 + pcb_clear)"                    # pocket half width
PH2 = "(pcb_h / 2 + pcb_clear)"                    # pocket half height
OW2 = "(%s + frame_wall)" % PW2                    # outer half width
OH2 = "(%s + frame_wall)" % PH2                    # outer half height
ZPAD = "(frame_plate + relief_depth)"              # board front face
ZBACK = "(frame_plate + relief_depth + pcb_t + frame_back)"
OPEN_SIDES = False  # True cuts the walls down to the pads, to see whether the board seats on them


def run(_context: str):
    app = adsk.core.Application.get()
    app.documents.add(adsk.core.DocumentTypes.FusionDesignDocumentType)
    design = adsk.fusion.Design.cast(app.activeProduct)
    be.DESIGN = design
    be._AXES.clear()
    be._REG.clear()
    del be.TIES[:]
    design.designType = adsk.fusion.DesignTypes.ParametricDesignType
    design.fusionUnitsManager.distanceDisplayUnits = adsk.fusion.DistanceUnits.MillimeterDistanceUnits
    for n, e, c in PARAMS:
        design.userParameters.add(n, VI(e), "mm", c)
    root = design.rootComponent
    occ = root.occurrences.addNewComponent(adsk.core.Matrix3D.create())
    fr = occ.component
    fr.name = "OLED Test Frame"
    CUT = be.CUT

    f = be.box(fr, neg(OW2), neg(OH2), "0 mm", OW2, OH2, ZBACK, be.NEW, "Frame Block")
    body = f.bodies.item(0)
    body.name = "OLED Test Frame"
    # round the four outer vertical edges (the only edges parallel to Z so far)
    edges = adsk.core.ObjectCollection.create()
    for e in body.edges:
        g = e.geometry
        if isinstance(g, adsk.core.Line3D) and abs(g.startPoint.x - g.endPoint.x) < 1e-9 and abs(g.startPoint.y - g.endPoint.y) < 1e-9:
            edges.add(e)
    fi = fr.features.filletFeatures.createInput()
    fi.edgeSetInputs.addConstantRadiusEdgeSet(edges, VI("corner_r"), True)
    fr.features.filletFeatures.add(fi).name = "Outer Corners"

    be.box(fr, neg(PW2), neg(PH2), ZPAD, PW2, PH2, ZBACK, CUT, "Board Pocket", [body])
    be.box(fr, neg(PW2), "glass_dy - glass_h / 2 - glass_slack", "frame_plate",
           PW2, "glass_dy + glass_h / 2 + glass_slack", ZPAD, CUT, "Glass Band", [body])
    be.box(fr, neg("slot_w / 2"), neg(PH2), "frame_plate", "slot_w / 2", PH2, ZPAD, CUT, "Ribbon and Pin Slots", [body])
    be.box(fr, neg("slot_w / 2"), "glass_dy + glass_h / 2 + glass_slack", "frame_plate - pin_slot_extra",
           "slot_w / 2", PH2, "frame_plate", CUT, "Pin Slot Extra Depth", [body])
    be.box(fr, neg("va_w / 2 + win_margin"), "glass_dy + va_dy - va_h / 2 - win_margin", "0 mm",
           "va_w / 2 + win_margin", "glass_dy + va_dy + va_h / 2 + win_margin", "frame_plate", CUT, "Window", [body])
    # M2 pilots through the pads and plate (3 mm of material): an M2 x 4
    # screw reaches 2.4 mm past the board, so it stays clear of the front
    sk = be.new_sketch(fr, fr.xYConstructionPlane, "Board Screw Pilots")
    for x in ("hole_px / 2", neg("hole_px / 2")):
        for y in ("hole_py / 2", neg("hole_py / 2")):
            be.circle(sk, (x, y, "0 mm"), "pilot_d")
    be.extrude(fr, be.all_profiles(sk), ZPAD, CUT, "Board Screw Pilots", [body])
    if OPEN_SIDES:
        # cut the walls down to the pads so you can see the board sit on them;
        # suppress this feature in the timeline to get the walls back
        be.box(fr, neg("%s + 1 mm" % OW2), neg("%s + 1 mm" % OH2), ZPAD, "%s + 1 mm" % OW2, "%s + 1 mm" % OH2,
               "%s + 1 mm" % ZBACK, CUT, "Open Sides (test)", [body])

    # ---- report ----
    bb = body.boundingBox
    print("frame mm", [round(10 * q, 2) for q in (bb.minPoint.x, bb.minPoint.y, bb.minPoint.z, bb.maxPoint.x, bb.maxPoint.y, bb.maxPoint.z)],
          "solid", body.isSolid, "lumps", body.lumps.count)
    ev = lambda e: 10 * be.ev(e)  # be.ev gives cm
    pad_x = ev(PW2) - ev("slot_w / 2")
    pad_y = ev(PH2) - (ev("glass_h / 2 + glass_slack") + abs(ev("glass_dy")))
    print("pad size mm (x, y)", round(pad_x, 2), round(pad_y, 2))
    hx, hy, r = ev("hole_px / 2"), ev("hole_py / 2"), ev("pilot_d / 2")
    print("pilot to slot edge", round(hx - r - ev("slot_w / 2"), 2), "to glass band",
          round(hy - r - ev("glass_h / 2 + glass_slack") - abs(ev("glass_dy")), 2),
          "to pocket wall x", round(ev(PW2) - hx - r, 2), "y", round(ev(PH2) - hy - r, 2))
    loose = [s.name for s in fr.sketches if not s.isFullyConstrained]
    print("sketches not fully constrained:", loose, "ties:", be.TIES)
    tl = design.timeline
    bad = [(tl.item(i).name, tl.item(i).errorOrWarningMessage) for i in range(tl.count)
           if tl.item(i).healthState != adsk.fusion.FeatureHealthStates.HealthyFeatureHealthState]
    print("timeline items", tl.count, "unhealthy", bad)
    app.activeViewport.fit()
