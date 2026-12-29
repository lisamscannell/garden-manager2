"""ESPlants hub enclosure: a half flowerpot on a louvered saucer.

Run inside Fusion (through its MCP server's script runner, or Scripts and Add-Ins).
It opens a new design and builds everything from user parameters.

Y is up, the flat back is the XY plane, the front faces +Z. Every sketch point is
dimensioned from the sketch origin with an expression, so the model follows
Modify > Change Parameters. Two limits, both noted where they apply:
  - a position dimension keeps its side of the origin (it is written as abs(...)),
    so a parameter can't move a feature across the center line or the back plane;
  - the VEML7700 board is turned for the side the light window is on when the
    script runs (rerun the script if the window moves to the other side).

Printed parts (components): Pot, Saucer, Soil Cap, Back Plate, Cable Clamp.
"Electronics (reference)" holds stand-in boxes for collision checks; it is not printed.
"""
import adsk.core, adsk.fusion

VI = adsk.core.ValueInput.createByString
NEW = adsk.fusion.FeatureOperations.NewBodyFeatureOperation
CUT = adsk.fusion.FeatureOperations.CutFeatureOperation
JOIN = adsk.fusion.FeatureOperations.JoinFeatureOperation
H = adsk.fusion.DimensionOrientations.HorizontalDimensionOrientation
V = adsk.fusion.DimensionOrientations.VerticalDimensionOrientation

PARAMS = [
    # ---- shell ----
    ("wall", "2.0 mm", "Shell wall: five 0.4 mm perimeters"),
    ("clearance", "0.3 mm", "Per side, for parts dropped into pockets"),
    # saucer = louvered sensor pod
    ("saucer_h", "20 mm", "Saucer (sensor pod) height"),
    ("saucer_r", "46 mm", "Saucer outer radius"),
    ("blade_n", "3", "Louver blades in the saucer"),
    ("blade_t", "1.6 mm", "Louver blade thickness (vertical)"),
    ("blade_depth", "4 mm", "Louver blade depth (radial)"),
    ("blade_drop", "4 mm", "Blade inner edge above its outer edge: equal to the depth = 45 deg, printable"),
    ("post_n", "5", "Posts holding the blades"),
    ("post_w", "3 mm", "Post size"),
    # pot
    ("body_h", "96 mm", "Pot body height, saucer top to rim"),
    ("r_bot", "38 mm", "Pot outer radius at the floor"),
    ("r_top", "48 mm", "Pot outer radius under the rim"),
    ("rim_h", "22 mm", "Rim band height"),
    ("rim_out", "4 mm", "Rim stands proud of the body by this much"),
    # openings
    ("cable_w", "46 mm", "Cable channel width: 3x16 probe header (41) plus room"),
    ("chan_w", "cable_w + 4 mm", "Saucer cable channel and clamp bar width: the bar runs 2.3 mm past each clamp screw (the pot's floor slot stays cable_w)"),
    ("cable_d", "15.5 mm", "Cable channel depth from the back: probe plugs plus the cable clamp; clear of the SHT31"),
    # soil cap
    ("cap_t", "3 mm", "Soil cap thickness"),
    ("cap_recess", "3 mm", "Soil cap sits this far below the rim top"),
    ("light_d", "8 mm", "Light sensor window diameter"),
    ("button_d", "12.2 mm", "Panel-mount button hole, best on the button test (11.7 mm thread)"),
    ("button_x", "25 mm", "Button center, right of center: away from the OLED below the front"),
    ("button_z", "25 mm", "Button center from the back"),
    ("light_x", "-button_x", "Light window center: mirrors the button"),
    ("light_z", "button_z", "Light window distance from the back: mirrors the button"),
    # back plate
    ("back_t", "4 mm", "Back plate thickness (room for counterbores)"),
    ("keyhole_d", "8 mm", "Keyhole head diameter (screw head)"),
    ("keyhole_slot", "4 mm", "Keyhole slot width (screw shank)"),
    ("keyhole_len", "8 mm", "Keyhole slot length above the head"),
    ("keyhole_pitch", "30 mm", "Distance between the two keyholes"),
    ("keyhole_drop", "30 mm", "Keyhole head centers below the rim top"),
    # ---- structure ----
    ("insert_hole_d", "4.2 mm", "M3 heat-set insert hole, best on the coupon (Kadrick M3 x 5: 4.5 at the top, 3.9 at the bottom)"),
    ("insert_depth", "6 mm", "Insert hole depth in the pot and saucer bosses (M3 x 5 insert, M3 x 8 screw)"),
    ("boss_d", "8 mm", "Insert boss diameter"),
    ("boss_len", "8 mm", "Boss length from the back plane"),
    ("screw_clear_d", "3.4 mm", "M3 clearance hole"),
    ("cbore_d", "6.5 mm", "Counterbore for M3 button/pan heads"),
    ("cbore_depth", "1.8 mm", "Counterbore depth"),
    ("key_pocket", "3 mm", "Space behind a keyhole for the wall screw head"),
    ("ledge_w", "2 mm", "Soil cap ledge width (45 deg underside)"),
    ("board_w", "50 mm", "Main protoboard width (50 x 70 board, used uncut)"),
    ("board_h", "70 mm", "Main protoboard height"),
    ("board_y0", "46.7 mm", "Main protoboard bottom edge: clears the header board and mux"),
    ("board_hole_inset", "2 mm", "Main protoboard corner hole from each edge (its own 2 mm holes)"),
    ("standoff_d", "5 mm", "Main board standoff diameter: M2 x 8 screws cut their own thread; 8 mm would reach the keyhole pockets"),
    ("standoff_h", "14 mm", "Main board standoffs: put the ESP32 USB plug in front of the header board"),
    # ---- OLED: layout from the test frame (build_oled_frame.py), settled by test prints ----
    ("oled_glass_w", "26.7 mm", "OLED glass width (common 0.96 in panel)"),
    ("oled_glass_h", "19.26 mm", "OLED glass height (standard panel; not measured)"),
    ("oled_glass_top_gap", "4 mm", "Board's top (pin) edge to the top of the glass (measured)"),
    ("oled_va_w", "23.74 mm", "OLED viewing area width"),
    ("oled_va_h", "12.86 mm", "OLED viewing area height"),
    ("oled_va_dy", "2 mm", "Viewing area center above the glass center (test frame)"),
    ("oled_y", "95 mm", "OLED glass center height above the saucer's foot"),
    ("oled_pcb_w", "27.3 mm", "OLED board width (confirmed)"),
    ("oled_pcb_h", "27.8 mm", "OLED board height (confirmed)"),
    ("oled_hole_px", "23.3 mm", "OLED hole spacing across (confirmed)"),
    ("oled_hole_py", "23.8 mm", "OLED hole spacing up (confirmed)"),
    ("oled_glass_dy", "oled_pcb_h / 2 - oled_glass_top_gap - oled_glass_h / 2", "Glass center above the board center"),
    ("oled_glass_slack", "0.5 mm", "Glass band room above and below the glass, per side"),
    ("oled_relief", "1.8 mm", "Board front face to glass front face: depth of the glass band and ribbon/pin slots (test frame)"),
    ("oled_slot_w", "14 mm", "Ribbon (bottom) and pin (top) slot width"),
    ("oled_pin_slot_extra", "0.5 mm", "Pin slot cut this much deeper than the glass band"),
    ("oled_win_margin", "0.4 mm", "Window margin around the viewing area, per side"),
    ("oled_screw_depth", "3 mm", "M2 pilot depth into the pad (M2 x 4 screws through the 1.6 mm board)"),
    ("oled_face_z", "40.5 mm", "OLED glass front face distance from the back"),
    ("oled_win_taper", "45 deg", "Window bevel; 45 deg so the window's top face prints without sagging"),
    # ---- sensors ----
    ("veml_hole_pitch", "11 mm", "VEML7700 hole spacing (measured)"),
    ("veml_hole_x", "5.6 mm", "VEML7700: sensor to hole column (6.6 from the photo was 1 mm too far on the first print)"),
    ("veml_hole_y0", "5.2 mm", "VEML7700: sensor to first hole, across the board"),
    ("veml_post_h", "2 mm", "VEML7700 posts under the cap"),
    ("sht_x", "-17 mm", "SHT31 board center, left/right (clear of the USB passage)"),
    ("sht_z", "26.5 mm", "SHT31 board center from the back: its plugs come up in front of the header board"),
    ("sht_post_h", "5 mm", "SHT31 post height above the saucer floor: the header pins (8.5 above the board) end 2.9 mm under the pot floor"),
    ("m2_pilot_d", "1.8 mm", "Best on the coupon: pilot for an M2 machine screw cutting its own thread in the plastic"),
    ("sht_pin_x", "sht_x + 5.1 mm", "SHT31 header pin row, left/right (board turned so its pins face the USB passage)"),
    ("sht_slot_w", "4 mm", "Slot in the pot floor for the SHT31's four female plugs, left/right (plugs 2.5)"),
    ("sht_slot_l", "12 mm", "SHT31 plug slot, front to back (four plugs 10.2)"),
    # ---- probe header board and USB passage ----
    ("hdr_board_w", "58 mm", "Header board width: 3x16 probe headers underneath, mux on top"),
    ("hdr_board_d", "21 mm", "Header board depth (back to front): 8 hole rows, the front one for the wires up to the main board"),
    ("hdr_board_y", "30 mm", "Header board underside height above the saucer's foot"),
    ("hdr_board_z0", "0.5 mm", "Header board back edge from the back plate"),
    ("probe_z", "hdr_board_z0 + hdr_board_d / 2 - 1.27 mm", "Probe pins' middle row from the back plate (hole row 4 of 8); the cables and clamp line up with it"),
    ("hdr_post_d", "7 mm", "Header board posts: 1.5 mm of wall around the M3 insert hole; wider would hang over the floor slot"),
    ("hdr_post_back_x", "10.5 * 2.54 mm", "Back posts, left/right of center: on the board's hole columns 1 and 22"),
    ("hdr_post_back_z", "hdr_board_z0 + hdr_board_d / 2 - 2.5 * 2.54 mm", "Back posts from the back plate: hole row 2 of 8"),
    ("hdr_post_front_x", "10.5 * 2.54 mm", "Front posts, left/right of center: hole columns 1 and 22, outside the mux so the screws stay reachable"),
    ("hdr_post_front_z", "hdr_board_z0 + hdr_board_d / 2 + 2.5 * 2.54 mm", "Front posts from the back plate: hole row 7 of 8 (clear of the floor slot)"),
    ("usb_w", "13 mm", "USB plug passage width (micro-USB plug about 11)"),
    ("usb_z1", "32 mm", "USB passage front edge from the back"),
    ("exit_h", "6 mm", "Cable exit notch in the back plate (shelf use: cables leave backwards, under the clamp)"),
    # ---- probe cable clamp ----
    ("clamp_y0", "7 mm", "Clamp bottom above the saucer's foot (exit notch is below it)"),
    ("clamp_y1", "12.5 mm", "Clamp top: just under the plug bodies"),
    ("cable_t", "3 mm", "Flat servo cable width, front to back"),
    ("foam_t", "1 mm", "Foam or felt on the clamp bar, compressed"),
    ("clamp_gap", "0.3 mm", "Clamp bar clearance to the channel walls"),
    ("clamp_rib_w", "40 mm", "Rib width: the cable row is 41 mm on 2.54 pitch minus one cable gap"),
    ("clamp_screw_x", "21.6 mm", "Clamp screws, left/right of center (beside the cable row)"),
    ("m2_clear_d", "2.4 mm", "M2 clearance hole"),
    ("m2_cbore_d", "4.5 mm", "M2 button head counterbore (head 3.5)"),
    ("m2_cbore_depth", "2.8 mm", "M2 counterbore depth: leaves 1.2 mm of plate, so an M2 x 16 gets 2.6 mm into the clamp bar"),
    # ---- soil cap screw ----
    ("cap_screw_x", "0 mm", "Cap screw, left/right (centered)"),
    ("cap_screw_z", "4 mm", "Cap screw from the back"),
    ("cap_block", "8 mm", "Cap screw block size on the back plate"),
    ("cap_block_h", "10 mm", "Cap screw block height under the cap"),
    # ---- stand-ins (reference only) ----
    ("button_body_d", "11.7 mm", "Button threaded body diameter (measured)"),
    ("button_body_len", "16.5 mm", "Button threaded body length below the cap's top face (measured)"),
    ("button_nut", "16 mm", "Button nut across corners (typical; reference only)"),
    ("button_nut_t", "2 mm", "Button nut thickness (reference only)"),
    ("button_lugs", "6 mm", "Solder lugs and wire bends below the body (assumed; reference only)"),
    ("oled_pin_len", "8.5 mm", "OLED header pins behind its board, with wire connectors on them (reference only)"),
]

# frequently used heights
Y1 = "(saucer_h + body_h)"                                   # rim bottom
Y2 = "(saucer_h + body_h + rim_h)"                           # rim top
RR = "(r_top + rim_out)"                                     # rim outer radius
YCAP = "(saucer_h + body_h + rim_h - cap_recess - cap_t)"    # soil cap underside
YTOP = "(saucer_h + body_h + rim_h - cap_recess)"            # soil cap top
TOP_BOSS_Y = "(%s - 7 mm)" % YCAP
PCY = "(oled_y - oled_glass_dy)"                             # OLED board center height
OLED_ZB = "(oled_face_z - oled_relief)"                     # OLED pad back face = board front face

DESIGN = None


def ev(expr):
    return DESIGN.unitsManager.evaluateExpression(expr, "mm")


def neg(e):
    return "-(%s)" % e


def P(x, y, z=0.0):
    return adsk.core.Point3D.create(x, y, z)


# ---------------------------------------------------------------- sketch helpers
def axmap(sk):
    """Which model axis (0=x, 1=y, 2=z) and sign each sketch axis follows."""
    out = []
    for v in (sk.xDirection, sk.yDirection):
        for i, c in enumerate((v.x, v.y, v.z)):
            if abs(abs(c) - 1) < 1e-6:
                out.append((i, 1 if c > 0 else -1))
                break
        else:
            raise RuntimeError("sketch %s is not on an axis plane" % sk.name)
    return out


def sk_expr(sk, xyz):
    """Model-space (x, y, z) expressions -> sketch-space (u, v) expressions."""
    (iu, su), (iv, sv) = axmap(sk)
    u, v = xyz[iu], xyz[iv]
    return (u if su > 0 else neg(u)), (v if sv > 0 else neg(v))


def axis_lines(sk):
    """Construction lines along the sketch's own axes through its origin (made once)."""
    key = sk.entityToken
    if key in _AXES:
        return _AXES[key]
    o = sk.originPoint
    lines = sk.sketchCurves.sketchLines
    hz = lines.addByTwoPoints(o, P(1, 0))
    vt = lines.addByTwoPoints(o, P(0, 1))
    for ln in (hz, vt):
        ln.isConstruction = True
    sk.geometricConstraints.addHorizontal(hz)
    sk.geometricConstraints.addVertical(vt)
    sk.sketchDimensions.addDistanceDimension(hz.startSketchPoint, hz.endSketchPoint, H, P(0.5, -0.3)).parameter.expression = "10 mm"
    sk.sketchDimensions.addDistanceDimension(vt.startSketchPoint, vt.endSketchPoint, V, P(-0.3, 0.5)).parameter.expression = "10 mm"
    _AXES[key] = (hz, vt)
    return hz, vt


_AXES = {}


_REG = {}
TIES = []


def _plain(e):
    e = e.strip()
    while e.startswith("-(") and e.endswith(")"):
        e = e[2:-1].strip()
    return e.replace(" ", "")


def place(sk, pt, ue, ve):
    """Pin a sketch point to (ue, ve) sketch-space expressions, measured from the origin.

    Fusion rejects a second origin dimension to a point that shares a coordinate with
    one already dimensioned, so such points are aligned to the first one instead."""
    gc = sk.geometricConstraints
    u, v = ev(ue), ev(ve)
    if abs(u) < 1e-6 and abs(v) < 1e-6:
        gc.addCoincident(pt, sk.originPoint)
        return
    reg = _REG.setdefault(sk.entityToken, {})
    for axis, val, expr, orient in (("u", u, ue, H), ("v", v, ve, V)):
        if abs(val) < 1e-6:
            hz, vt = axis_lines(sk)
            gc.addCoincident(pt, vt if axis == "u" else hz)
            continue
        key = (axis, round(val, 6))
        if key in reg:
            other, oexpr = reg[key]
            if other.entityToken == pt.entityToken:
                continue
            if axis == "u":
                gc.addVerticalPoints(pt, other)
            else:
                gc.addHorizontalPoints(pt, other)
            if _plain(oexpr) != _plain(expr):
                TIES.append("%s: %s tied to %s" % (sk.name, expr, oexpr))
            continue
        tp = P(u / 2, v + 0.4) if axis == "u" else P(u + 0.4, v / 2)
        d = sk.sketchDimensions.addDistanceDimension(sk.originPoint, pt, orient, tp)
        d.parameter.expression = "abs(%s)" % expr
        reg[key] = (pt, expr)


def check_map(sk, xyz, uv):
    """Self-check: the expression mapping agrees with Fusion's own model-to-sketch transform."""
    m = [ev(e) if e is not None else 0.0 for e in xyz]
    q = sk.modelToSketchSpace(P(m[0], m[1], m[2]))
    if abs(q.x - ev(uv[0])) > 1e-6 or abs(q.y - ev(uv[1])) > 1e-6:
        raise RuntimeError("sketch %s: mapping mismatch (%s vs %s)" % (sk.name, (q.x, q.y), (ev(uv[0]), ev(uv[1]))))


def pt_uv(sk, xyz):
    uv = sk_expr(sk, xyz)
    check_map(sk, xyz, uv)
    return uv


def polyline(sk, pts3):
    """Closed polyline through model-space expression points; every vertex is dimensioned."""
    uvs = [pt_uv(sk, p) for p in pts3]
    lines = sk.sketchCurves.sketchLines
    out = []
    for i in range(len(uvs)):
        a = out[-1].endSketchPoint if out else P(ev(uvs[i][0]), ev(uvs[i][1]))
        j = (i + 1) % len(uvs)
        b = out[0].startSketchPoint if i == len(uvs) - 1 else P(ev(uvs[j][0]), ev(uvs[j][1]))
        out.append(lines.addByTwoPoints(a, b))
    for i, ln in enumerate(out):
        place(sk, ln.startSketchPoint, *uvs[i])
    return out


def rect(sk, p0, p1):
    """Axis-aligned rectangle between two model-space expression corners."""
    a, b = pt_uv(sk, p0), pt_uv(sk, p1)
    pa, pb = P(ev(a[0]), ev(a[1])), P(ev(b[0]), ev(b[1]))
    n0 = sk.geometricConstraints.count
    lines = sk.sketchCurves.sketchLines.addTwoPointRectangle(pa, pb)
    if sk.geometricConstraints.count - n0 < 4:
        for ln in lines:
            s, e = ln.startSketchPoint.geometry, ln.endSketchPoint.geometry
            if abs(s.x - e.x) < 1e-9:
                sk.geometricConstraints.addVertical(ln)
            else:
                sk.geometricConstraints.addHorizontal(ln)
    pts = {}
    for ln in lines:
        for sp_ in (ln.startSketchPoint, ln.endSketchPoint):
            pts[sp_.entityToken] = sp_
    def nearest(q):
        return min(pts.values(), key=lambda s: (s.geometry.x - q.x) ** 2 + (s.geometry.y - q.y) ** 2)
    place(sk, nearest(pa), *a)
    place(sk, nearest(pb), *b)
    return lines


def circle(sk, c3, d_expr):
    uv = pt_uv(sk, c3)
    c = sk.sketchCurves.sketchCircles.addByCenterRadius(P(ev(uv[0]), ev(uv[1])), ev(d_expr) / 2)
    place(sk, c.centerSketchPoint, *uv)
    d = sk.sketchDimensions.addDiameterDimension(c, P(ev(uv[0]) + ev(d_expr), ev(uv[1]) + ev(d_expr)))
    d.parameter.expression = d_expr
    return c


def half_disc(sk, r_expr, y_expr):
    """Half disc (z >= 0) of radius r centered on the Y axis, on a horizontal sketch."""
    p_r = pt_uv(sk, (r_expr, y_expr, "0 mm"))
    p_l = pt_uv(sk, (neg(r_expr), y_expr, "0 mm"))
    p_f = pt_uv(sk, ("0 mm", y_expr, r_expr))
    a = sk.sketchCurves.sketchArcs.addByThreePoints(P(ev(p_r[0]), ev(p_r[1])), P(ev(p_f[0]), ev(p_f[1])), P(ev(p_l[0]), ev(p_l[1])))
    sk.sketchCurves.sketchLines.addByTwoPoints(a.startSketchPoint, a.endSketchPoint)
    sk.geometricConstraints.addCoincident(a.centerSketchPoint, sk.originPoint)
    hz, vt = axis_lines(sk)
    s, e = a.startSketchPoint, a.endSketchPoint
    ur = ev(p_r[0])
    if abs(e.geometry.x - ur) < abs(s.geometry.x - ur):
        s, e = e, s                       # s = the model +X end
    place(sk, s, *p_r)
    sk.geometricConstraints.addCoincident(e, hz)
    return a


def all_profiles(sk):
    return [sk.profiles.item(i) for i in range(sk.profiles.count)]


def new_sketch(comp, plane, name):
    sk = comp.sketches.add(plane)
    sk.name = name
    return sk


# ---------------------------------------------------------------- feature helpers
def plane_y(comp, expr, name):
    pi = comp.constructionPlanes.createInput()
    pi.setByOffset(comp.xZConstructionPlane, VI(expr))
    pl = comp.constructionPlanes.add(pi)
    pl.name = name
    return pl


def plane_z(comp, expr, name):
    pi = comp.constructionPlanes.createInput()
    pi.setByOffset(comp.xYConstructionPlane, VI(expr))
    pl = comp.constructionPlanes.add(pi)
    pl.name = name
    pl.isLightBulbOn = False
    return pl


def extrude(comp, profs, expr, op, name, targets=None, start_expr=None, symmetric=False):
    ex = comp.features.extrudeFeatures
    coll = adsk.core.ObjectCollection.create()
    for p in profs:
        coll.add(p)
    inp = ex.createInput(coll, op)
    if symmetric:
        inp.setSymmetricExtent(VI(expr), True)
    else:
        inp.setDistanceExtent(False, VI(expr))
    if start_expr:
        inp.startExtent = adsk.fusion.OffsetStartDefinition.create(VI(start_expr))
    if targets:
        inp.participantBodies = targets
    f = ex.add(inp)
    f.name = name
    return f


def revolve(comp, prof, op, name, targets=None):
    rv = comp.features.revolveFeatures
    inp = rv.createInput(prof, comp.yConstructionAxis, op)
    inp.setAngleExtent(False, VI("180 deg"))
    if targets:
        inp.participantBodies = targets
    f = rv.add(inp)
    f.name = name
    return f


def box(comp, x0, y0, z0, x1, y1, z1, op, name, targets=None):
    """Axis-aligned box from expression corners: a rectangle at z0, extruded to z1."""
    pl = plane_z(comp, z0, name + " Plane")
    sk = new_sketch(comp, pl, name)
    rect(sk, (x0, y0, z0), (x1, y1, z0))
    return extrude(comp, [sk.profiles.item(0)], "(%s) - (%s)" % (z1, z0), op, name, targets)


def ref_box(ref, name, x0, y0, z0, x1, y1, z1):
    f = box(ref, x0, y0, z0, x1, y1, z1, NEW, name)
    f.bodies.item(0).name = name


# ================================================================ build
def run(_context: str):
    global DESIGN
    app = adsk.core.Application.get()
    app.documents.add(adsk.core.DocumentTypes.FusionDesignDocumentType)
    design = adsk.fusion.Design.cast(app.activeProduct)
    DESIGN = design
    _AXES.clear()
    _REG.clear()
    del TIES[:]
    design.designType = adsk.fusion.DesignTypes.ParametricDesignType
    design.fusionUnitsManager.distanceDisplayUnits = adsk.fusion.DistanceUnits.MillimeterDistanceUnits
    root = design.rootComponent
    for n, e, c in PARAMS:
        unit = "deg" if e.endswith("deg") else ("" if e.replace(".", "").isdigit() else "mm")
        design.userParameters.add(n, VI(e), unit, c)
    v = {n: design.userParameters.itemByName(n).value for n, _, _ in PARAMS}

    def new_comp(name):
        occ = root.occurrences.addNewComponent(adsk.core.Matrix3D.create())
        occ.component.name = name
        return occ.component

    pot = new_comp("Pot")
    sau = new_comp("Saucer")
    cap = new_comp("Soil Cap")
    back = new_comp("Back Plate")
    clamp = new_comp("Cable Clamp")
    ref = new_comp("Electronics (reference)")

    build_pot(pot, v)
    build_saucer(sau, v)
    build_cap(cap, v)
    build_back(back, v)
    build_clamp(clamp)
    build_ref(ref, v)

    # ---- report ----
    for comp in (pot, sau, cap, back, clamp):
        for b in comp.bRepBodies:
            bb = b.boundingBox
            print(comp.name, b.name, "mm", [round(10 * q, 1) for q in (bb.minPoint.x, bb.minPoint.y, bb.minPoint.z, bb.maxPoint.x, bb.maxPoint.y, bb.maxPoint.z)],
                  "vol cm3", round(b.volume, 1))
    loose = []
    for comp in design.allComponents:
        for sk in comp.sketches:
            if not sk.isFullyConstrained:
                loose.append(comp.name + "/" + sk.name)
    print("sketches not fully constrained:", loose)
    print("coordinate ties between different expressions:", TIES)
    bad = []
    tl = design.timeline
    for i in range(tl.count):
        it = tl.item(i)
        if it.healthState != adsk.fusion.FeatureHealthStates.HealthyFeatureHealthState:
            bad.append((it.name, it.errorOrWarningMessage))
    print("timeline items", tl.count, "unhealthy", bad)
    app.activeViewport.fit()


# ---------------------------------------------------------------- pot
def build_pot(pot, v):
    xy = pot.xYConstructionPlane
    sk = new_sketch(pot, xy, "Pot Profile")
    polyline(sk, [("0 mm", "saucer_h", None), ("r_bot", "saucer_h", None), ("r_top", Y1, None),
                  (RR, Y1, None), (RR, Y2, None), ("0 mm", Y2, None)])
    body = revolve(pot, sk.profiles.item(0), NEW, "Pot Revolve").bodies.item(0)
    body.name = "Pot"
    y1 = v["saucer_h"] + v["body_h"]
    y2 = y1 + v["rim_h"]

    # 45 deg collar under the rim: no overhang when printed upright
    edges = adsk.core.ObjectCollection.create()
    for e in body.edges:
        g = e.geometry
        if isinstance(g, adsk.core.Arc3D) and abs(g.radius - v["r_top"]) < 1e-4 and abs(g.center.y - y1) < 1e-4:
            edges.add(e)
    ch = pot.features.chamferFeatures
    ci = ch.createInput2()
    ci.chamferEdgeSets.addEqualDistanceChamferEdgeSet(edges, VI("rim_out - 0.01 mm"), False)
    ch.add(ci).name = "Rim Collar"

    # shell: open back and open top (the soil cap closes the top)
    rem = adsk.core.ObjectCollection.create()
    for f in body.faces:
        g = f.geometry
        if isinstance(g, adsk.core.Plane):
            n, c = g.normal, f.centroid
            if abs(abs(n.z) - 1) < 1e-6 and abs(c.z) < 1e-6:
                rem.add(f)
            elif abs(abs(n.y) - 1) < 1e-6 and abs(c.y - y2) < 1e-6:
                rem.add(f)
    si = pot.features.shellFeatures.createInput(rem, False)
    si.insideThickness = VI("wall")
    pot.features.shellFeatures.add(si).name = "Pot Shell"

    # floor openings: probe header slot, USB passage, SHT31 plug slot
    floor = plane_y(pot, "saucer_h - 1 mm", "Pot Floor Plane")
    sk = new_sketch(pot, floor, "Cable Slot")
    rect(sk, (neg("cable_w / 2"), None, "0 mm"), ("cable_w / 2", None, "cable_d"))
    extrude(pot, [sk.profiles.item(0)], "wall + 2 mm", CUT, "Cable Slot Cut", [body])
    sk = new_sketch(pot, floor, "USB Floor Slot")
    rect(sk, (neg("usb_w / 2"), None, "cable_d - 0.5 mm"), ("usb_w / 2", None, "usb_z1"))
    extrude(pot, [sk.profiles.item(0)], "wall + 2 mm", CUT, "USB Floor Slot", [body])
    sk = new_sketch(pot, floor, "SHT31 Plug Slot")
    rect(sk, ("sht_pin_x - sht_slot_w / 2", None, "sht_z - sht_slot_l / 2"), ("sht_pin_x + sht_slot_w / 2", None, "sht_z + sht_slot_l / 2"))
    extrude(pot, [sk.profiles.item(0)], "wall + 2 mm", CUT, "SHT31 Plug Slot", [body])

    # insert bosses for the back plate screws: two in the rim, two at the floor
    bx_top = "(%s - wall - boss_d / 2 + 0.5 mm)" % RR
    bx_bot = "(r_bot - wall - boss_d / 2 + 1 mm)"
    by_bot = "(saucer_h + wall + boss_d / 2)"
    pts = [(bx_top, TOP_BOSS_Y), (neg(bx_top), TOP_BOSS_Y), (bx_bot, by_bot), (neg(bx_bot), by_bot)]
    sk = new_sketch(pot, xy, "Pot Bosses")
    for x, y in pts:
        circle(sk, (x, y, None), "boss_d")
    extrude(pot, all_profiles(sk), "boss_len", JOIN, "Pot Bosses", [body])
    # fill between each boss and the wall, so no pockets are left where the round
    # boss meets the sloped wall: drawn past the outside, then clipped to the pot's
    # outer shape. Rim bosses: top flat, underside 45 deg from the boss's inner
    # tangent point (they hang off the wall when printed upright). Floor bosses:
    # from the floor up to the boss's top.
    big = "(%s + 5 mm)" % RR
    ty = "(%s - 0.7071 * boss_d / 2)" % TOP_BOSS_Y
    tx = "(%s - 0.7071 * boss_d / 2)" % bx_top
    sk = new_sketch(pot, xy, "Boss Fills")
    for s in (lambda e: e, neg):
        polyline(sk, [(s(bx_top), "%s + boss_d / 2" % TOP_BOSS_Y, None), (s(big), "%s + boss_d / 2" % TOP_BOSS_Y, None),
                      (s(big), "%s - (%s - %s)" % (ty, big, tx), None), (s(tx), ty, None)])
        # its inner-lower corner squared off too, so the boss doesn't meet the floor in a cusp
        polyline(sk, [(s("%s - boss_d / 2" % bx_bot), "saucer_h", None), (s(big), "saucer_h", None),
                      (s(big), "%s + boss_d / 2" % by_bot, None), (s(bx_bot), "%s + boss_d / 2" % by_bot, None),
                      (s(bx_bot), by_bot, None), (s("%s - boss_d / 2" % bx_bot), by_bot, None)])
    fill = extrude(pot, all_profiles(sk), "boss_len", NEW, "Boss Fills").bodies
    tool = revolve(pot, pot.sketches.itemByName("Pot Profile").profiles.item(0), NEW, "Pot Outer Tool (boss fills)").bodies.item(0)
    cb = pot.features.combineFeatures
    tools = adsk.core.ObjectCollection.create()
    tools.add(tool)
    for i in range(fill.count):
        ci = cb.createInput(fill.item(i), tools)
        ci.operation = adsk.fusion.FeatureOperations.IntersectFeatureOperation
        ci.isKeepToolBodies = i < fill.count - 1
        cb.add(ci).name = "Clip Boss Fill"
    tools = adsk.core.ObjectCollection.create()
    for i in range(fill.count):
        tools.add(fill.item(i))
    ci = cb.createInput(body, tools)
    ci.operation = JOIN
    cb.add(ci).name = "Join Boss Fills"
    sk = new_sketch(pot, xy, "Pot Insert Holes")
    for x, y in pts:
        circle(sk, (x, y, None), "insert_hole_d")
    extrude(pot, all_profiles(sk), "insert_depth", CUT, "Pot Insert Holes", [body])

    # soil cap ledge inside the rim (45 deg underside)
    sk = new_sketch(pot, xy, "Cap Ledge Profile")
    ri = "(%s - wall)" % RR
    polyline(sk, [("%s + 0.5 mm" % ri, YCAP, None), ("%s - ledge_w" % ri, YCAP, None),
                  ("%s + 0.5 mm" % ri, "%s - ledge_w - 0.5 mm" % YCAP, None)])
    revolve(pot, sk.profiles.item(0), JOIN, "Cap Ledge", [body])

    # header board posts on the pot floor
    ftop = plane_y(pot, "saucer_h + wall", "Pot Floor Top")
    hp = [("hdr_post_back_x", "hdr_post_back_z"), (neg("hdr_post_back_x"), "hdr_post_back_z"),
          ("hdr_post_front_x", "hdr_post_front_z"), (neg("hdr_post_front_x"), "hdr_post_front_z")]
    sk = new_sketch(pot, ftop, "Header Board Posts")
    for x, z in hp:
        circle(sk, (x, None, z), "hdr_post_d")
    extrude(pot, all_profiles(sk), "hdr_board_y - saucer_h - wall", JOIN, "Header Board Posts", [body])
    sk = new_sketch(pot, ftop, "Header Board Insert Holes")
    for x, z in hp:
        circle(sk, (x, None, z), "insert_hole_d")
    extrude(pot, all_profiles(sk), "hdr_board_y - saucer_h - wall", CUT, "Header Board Insert Holes", [body])

    # OLED pad: a flat land inside the wall, its underside sloped 45 deg so it prints upright
    yz = pot.yZConstructionPlane
    sk = new_sketch(pot, yz, "OLED Pad Profile")
    # up through the rim collar, not just to the board's edge: the window's 45 deg
    # bevel exits the wall in the collar, and the collar's shell alone is too thin
    # there (the bevel broke through it), so the bevel always cuts into solid
    # shortcut: assumes the board's top stays below the collar (oled_y up to about 102 mm)
    y_hi = "(%s + rim_out)" % Y1
    y_lo = "(%s - oled_pcb_h / 2 - 0.5 mm)" % PCY
    zf = "(oled_face_z + 10 mm)"
    polyline(sk, [(None, y_hi, OLED_ZB), (None, y_lo, OLED_ZB),
                  (None, "%s - (%s - %s)" % (y_lo, zf, OLED_ZB), zf), (None, y_hi, zf)])
    # as wide as the window's bevel gets (45 deg over its 12 mm cut), so the bevel never reaches the thin shell
    pad = extrude(pot, [sk.profiles.item(0)], "oled_va_w + 2 * oled_win_margin + 24 mm", NEW, "OLED Pad", symmetric=True).bodies.item(0)
    # clip the pad to the pot's outer shape, then join it
    tool = revolve(pot, pot.sketches.itemByName("Pot Profile").profiles.item(0), NEW, "Pot Outer Tool").bodies.item(0)
    cb = pot.features.combineFeatures
    tools = adsk.core.ObjectCollection.create()
    tools.add(tool)
    ci = cb.createInput(pad, tools)
    ci.operation = adsk.fusion.FeatureOperations.IntersectFeatureOperation
    ci.isKeepToolBodies = False
    cb.add(ci).name = "Clip OLED Pad"
    tools = adsk.core.ObjectCollection.create()
    tools.add(pad)
    ci = cb.createInput(body, tools)
    ci.operation = JOIN
    cb.add(ci).name = "Join OLED Pad"
    # the glass can't sit in a closed pocket (ribbon below it, pins above), so the
    # pad gets a plus-shaped relief: a band across the board for the glass, and a
    # slot up and down through the pad's edges; the four corners left are the seats
    box(pot, neg("oled_pcb_w / 2 + clearance"), "oled_y - oled_glass_h / 2 - oled_glass_slack", OLED_ZB,
        "oled_pcb_w / 2 + clearance", "oled_y + oled_glass_h / 2 + oled_glass_slack", "oled_face_z", CUT, "OLED Glass Band", [body])
    box(pot, neg("oled_slot_w / 2"), y_lo, OLED_ZB, "oled_slot_w / 2", y_hi, "oled_face_z", CUT, "OLED Ribbon and Pin Slots", [body])
    box(pot, neg("oled_slot_w / 2"), "oled_y + oled_glass_h / 2 + oled_glass_slack", "oled_face_z",
        "oled_slot_w / 2", y_hi, "oled_face_z + oled_pin_slot_extra", CUT, "OLED Pin Slot Extra Depth", [body])
    # M2 pilots at the board's four corner holes: the screws set the OLED's position
    bpl = plane_z(pot, OLED_ZB, "OLED Board Face")
    sk = new_sketch(pot, bpl, "OLED Screw Pilots")
    for x in ("oled_hole_px / 2", neg("oled_hole_px / 2")):
        for y in ("%s + oled_hole_py / 2" % PCY, "%s - oled_hole_py / 2" % PCY):
            circle(sk, (x, y, OLED_ZB), "m2_pilot_d")
    extrude(pot, all_profiles(sk), "oled_screw_depth", CUT, "OLED Screw Pilots", [body])
    # viewing window, bevelled outward
    fp = plane_z(pot, "oled_face_z", "OLED Face Plane")
    sk = new_sketch(pot, fp, "OLED Window")
    rect(sk, (neg("oled_va_w / 2 + oled_win_margin"), "oled_y + oled_va_dy - oled_va_h / 2 - oled_win_margin", "oled_face_z"),
         ("oled_va_w / 2 + oled_win_margin", "oled_y + oled_va_dy + oled_va_h / 2 + oled_win_margin", "oled_face_z"))
    ex = pot.features.extrudeFeatures
    inp = ex.createInput(sk.profiles.item(0), CUT)
    inp.setOneSideExtent(adsk.fusion.DistanceExtentDefinition.create(VI("12 mm")),
                         adsk.fusion.ExtentDirections.PositiveExtentDirection, VI("oled_win_taper"))
    inp.participantBodies = [body]
    ex.add(inp).name = "OLED Window"


# ---------------------------------------------------------------- saucer
def build_saucer(sau, v):
    xy, xz = sau.xYConstructionPlane, sau.xZConstructionPlane
    sk = new_sketch(sau, xy, "Saucer Floor Profile")
    polyline(sk, [("0 mm", "0 mm", None), ("saucer_r - 0.1 mm", "0 mm", None),
                  ("saucer_r - 0.1 mm", "wall", None), ("0 mm", "wall", None)])
    body = revolve(sau, sk.profiles.item(0), NEW, "Saucer Floor").bodies.item(0)
    body.name = "Saucer"

    # posts first, patterned around the front; the blades then join onto them
    sk = new_sketch(sau, xz, "Louver Post")
    rc = "(saucer_r - post_w / 2 - 0.5 mm)"
    cx, cz = "(%s * cos(6 deg))" % rc, "(%s * sin(6 deg))" % rc
    # a square turned 6 deg with the post, so its sides run radial and tangential
    c6, s6 = "cos(6 deg)", "sin(6 deg)"
    h = "(post_w / 2)"
    corners = []
    for a_, b_ in ((-1, -1), (1, -1), (1, 1), (-1, 1)):     # radial, tangential
        corners.append(("%s + (%d) * %s * %s - (%d) * %s * %s" % (cx, a_, h, c6, b_, h, s6), None,
                        "%s + (%d) * %s * %s + (%d) * %s * %s" % (cz, a_, h, s6, b_, h, c6)))
    polyline(sk, corners)
    post = extrude(sau, [sk.profiles.item(0)], "saucer_h", JOIN, "Louver Post", [body])
    cp = sau.features.circularPatternFeatures
    ents = adsk.core.ObjectCollection.create()
    ents.add(post)
    cpi = cp.createInput(ents, sau.yConstructionAxis)
    cpi.quantity = VI("post_n")
    cpi.totalAngle = VI("-168 deg")
    cpi.isSymmetric = False
    cp.add(cpi).name = "Louver Posts"

    # louver blades: sloped rings, inner edge higher than outer, patterned up the saucer.
    # Each one cuts through the posts, so every patterned copy joins the same body.
    sk = new_sketch(sau, xy, "Louver Blade")
    ri = "(saucer_r - blade_depth)"
    polyline(sk, [(ri, "wall + blade_drop", None), ("saucer_r", "wall", None),
                  ("saucer_r", "wall + blade_t", None), (ri, "wall + blade_drop + blade_t", None)])
    blade = revolve(sau, sk.profiles.item(0), JOIN, "Louver Blade", [body])
    rp = sau.features.rectangularPatternFeatures
    ents = adsk.core.ObjectCollection.create()
    ents.add(blade)
    pin = rp.createInput(ents, sau.yConstructionAxis, VI("blade_n"), VI("(saucer_h - wall) / blade_n"),
                         adsk.fusion.PatternDistanceType.SpacingPatternDistanceType)
    rp.add(pin).name = "Louver Blades"

    # cable channel: walled tube at the back, open top and bottom
    sk = new_sketch(sau, xz, "Cable Channel Walls")
    rect(sk, (neg("chan_w / 2 + wall"), None, "0 mm"), ("chan_w / 2 + wall", None, "cable_d + wall"))
    extrude(sau, [sk.profiles.item(0)], "saucer_h", JOIN, "Cable Channel Walls", [body])
    # USB passage walls: a tongue of the channel reaching forward
    sk = new_sketch(sau, xz, "USB Passage Walls")
    rect(sk, (neg("usb_w / 2 + wall"), None, "cable_d"), ("usb_w / 2 + wall", None, "usb_z1 + wall"))
    extrude(sau, [sk.profiles.item(0)], "saucer_h", JOIN, "USB Passage Walls", [body])
    # insert blocks beside the channel
    sk = new_sketch(sau, xz, "Saucer Insert Blocks")
    rect(sk, ("chan_w / 2 + wall / 2", None, "0 mm"), ("chan_w / 2 + wall + boss_d", None, "boss_d"))
    rect(sk, (neg("chan_w / 2 + wall + boss_d"), None, "0 mm"), (neg("chan_w / 2 + wall / 2"), None, "boss_d"))
    extrude(sau, all_profiles(sk), "saucer_h", JOIN, "Saucer Insert Blocks", [body])
    sk = new_sketch(sau, xz, "Cable Channel")
    rect(sk, (neg("chan_w / 2"), None, "0 mm"), ("chan_w / 2", None, "cable_d"))
    extrude(sau, [sk.profiles.item(0)], "saucer_h", CUT, "Cable Channel Cut", [body])
    sk = new_sketch(sau, xz, "USB Passage")
    rect(sk, (neg("usb_w / 2"), None, "cable_d - 0.5 mm"), ("usb_w / 2", None, "usb_z1"))
    extrude(sau, [sk.profiles.item(0)], "saucer_h", CUT, "USB Passage Cut", [body])
    sk = new_sketch(sau, xy, "Saucer Insert Holes")
    for x in ("chan_w / 2 + wall + boss_d / 2", neg("chan_w / 2 + wall + boss_d / 2")):
        circle(sk, (x, "saucer_h / 2", None), "insert_hole_d")
    extrude(sau, all_profiles(sk), "insert_depth", CUT, "Saucer Insert Holes", [body])

    # SHT31 on a post, turned so its header pins are on the right, under the pot floor's slot
    # (its one hole: 3.0 from the left, 2.9 from the front edge) and a rest pin clear of the solder joints
    hole = ("sht_x - 3.25 mm", None, "sht_z + 2.7 mm")
    pin_ = ("sht_x + 2 mm", None, "sht_z - 3.5 mm")
    sk = new_sketch(sau, xz, "SHT31 Posts")
    circle(sk, hole, "5 mm")
    circle(sk, pin_, "3 mm")
    extrude(sau, all_profiles(sk), "wall + sht_post_h", JOIN, "SHT31 Posts", [body])
    sk = new_sketch(sau, xz, "SHT31 Pilot")
    circle(sk, hole, "m2_pilot_d")
    extrude(sau, [sk.profiles.item(0)], "sht_post_h - 1 mm", CUT, "SHT31 Pilot", [body], start_expr="wall + 1 mm")


# ---------------------------------------------------------------- soil cap
def build_cap(cap, v):
    cpl = plane_y(cap, YCAP, "Cap Plane")
    sk = new_sketch(cap, cpl, "Cap Outline")
    half_disc(sk, "%s - wall - clearance" % RR, YCAP)
    body = extrude(cap, [sk.profiles.item(0)], "cap_t", NEW, "Cap").bodies.item(0)
    body.name = "Soil Cap"
    sk = new_sketch(cap, cpl, "Light Window and Button")
    circle(sk, ("light_x", YCAP, "light_z"), "light_d")
    circle(sk, ("button_x", YCAP, "button_z"), "button_d")
    extrude(cap, all_profiles(sk), "cap_t + 1 mm", CUT, "Light Window and Button Hole", [body])
    # cap screw hole, counterbored from the top
    sk = new_sketch(cap, cpl, "Cap Screw Hole")
    circle(sk, ("cap_screw_x", YCAP, "cap_screw_z"), "screw_clear_d")
    extrude(cap, [sk.profiles.item(0)], "cap_t + 1 mm", CUT, "Cap Screw Hole", [body])
    top = plane_y(cap, YTOP, "Cap Top")
    sk = new_sketch(cap, top, "Cap Screw Counterbore")
    circle(sk, ("cap_screw_x", YTOP, "cap_screw_z"), "cbore_d")
    extrude(cap, [sk.profiles.item(0)], "-cbore_depth", CUT, "Cap Screw Counterbore", [body])
    # VEML7700 posts under the light window; the board's hole edge faces the center line
    left = ev("light_x") < 0
    hx = "light_x + veml_hole_x" if left else "light_x - veml_hole_x"
    hz = ["light_z - veml_hole_y0", "light_z - veml_hole_y0 + veml_hole_pitch"]
    sk = new_sketch(cap, cpl, "VEML Posts")
    for z in hz:
        circle(sk, (hx, YCAP, z), "5 mm")
    extrude(cap, all_profiles(sk), "-veml_post_h", JOIN, "VEML Posts", [body])
    sk = new_sketch(cap, cpl, "VEML Pilots")
    for z in hz:
        circle(sk, (hx, YCAP, z), "m2_pilot_d")
    extrude(cap, all_profiles(sk), "-(veml_post_h + 2 mm)", CUT, "VEML Pilots", [body], start_expr="2 mm")


# ---------------------------------------------------------------- back plate
def build_back(back, v):
    xy = back.xYConstructionPlane
    sk = new_sketch(back, xy, "Back Outline")
    # the pot's rim collar is a chamfer measured along the sloped cone, so its lower
    # corner sits rim_out up the cone's slant, not straight below the rim
    cl = "((rim_out - 0.01 mm) / sqrt((r_top - r_bot) ^ 2 + body_h ^ 2))"
    xc1 = "(r_top - %s * (r_top - r_bot))" % cl
    yc1 = "(%s - %s * body_h)" % (Y1, cl)
    half = [("saucer_r", "0 mm"), ("saucer_r", "saucer_h"), ("r_bot", "saucer_h"), (xc1, yc1), (RR, Y1), (RR, Y2)]
    pts = [(neg("saucer_r"), "0 mm")] + half + [(neg(x), y) for x, y in reversed(half)][:-1]
    polyline(sk, [(x, y, None) for x, y in pts])
    body = extrude(back, [sk.profiles.item(0)], "-back_t", NEW, "Back Plate").bodies.item(0)
    body.name = "Back Plate"

    # keyholes and the closed pockets behind them
    yk = "(%s - keyhole_drop)" % Y2
    sides = ("keyhole_pitch / 2", neg("keyhole_pitch / 2"))
    sk = new_sketch(back, xy, "Keyholes")
    for x in sides:
        circle(sk, (x, yk, None), "keyhole_d")
        rect(sk, ("%s - keyhole_slot / 2" % x, yk, None), ("%s + keyhole_slot / 2" % x, "%s + keyhole_len" % yk, None))
    extrude(back, all_profiles(sk), "-(back_t + 1 mm)", CUT, "Keyhole Cuts", [body])
    sk = new_sketch(back, xy, "Keyhole Pockets")
    for x in sides:
        rect(sk, ("%s - keyhole_d / 2 - wall" % x, "%s - keyhole_d / 2 - wall" % yk, None),
             ("%s + keyhole_d / 2 + wall" % x, "%s + keyhole_len + wall" % yk, None))
    extrude(back, all_profiles(sk), "key_pocket + wall", JOIN, "Keyhole Pocket Blocks", [body])
    sk = new_sketch(back, xy, "Keyhole Cavities")
    for x in sides:
        rect(sk, ("%s - keyhole_d / 2" % x, "%s - keyhole_d / 2" % yk, None), ("%s + keyhole_d / 2" % x, "%s + keyhole_len" % yk, None))
    extrude(back, all_profiles(sk), "key_pocket", CUT, "Keyhole Cavities", [body])

    # screw holes to the pot and saucer inserts, counterbored from outside
    bx_top = "(%s - wall - boss_d / 2 + 0.5 mm)" % RR
    bx_bot = "(r_bot - wall - boss_d / 2 + 1 mm)"
    by_bot = "(saucer_h + wall + boss_d / 2)"
    sx = "(chan_w / 2 + wall + boss_d / 2)"
    holes = [(bx_top, TOP_BOSS_Y), (neg(bx_top), TOP_BOSS_Y), (bx_bot, by_bot), (neg(bx_bot), by_bot),
             (sx, "saucer_h / 2"), (neg(sx), "saucer_h / 2")]
    for nm, d, depth, start in (("Screw Clearance", "screw_clear_d", "-(back_t + 1 mm)", None),
                                ("Counterbores", "cbore_d", "cbore_depth", "-back_t")):
        sk = new_sketch(back, xy, nm)
        for x, y in holes:
            circle(sk, (x, y, None), d)
        extrude(back, all_profiles(sk), depth, CUT, nm, [body], start_expr=start)

    # main board standoffs
    sbx = "(board_w / 2 - board_hole_inset)"
    sby = ["board_y0 + board_hole_inset", "board_y0 + board_h - board_hole_inset"]
    for nm, d, op in (("Board Standoffs", "standoff_d", JOIN), ("Standoff Pilots", "m2_pilot_d", CUT)):
        sk = new_sketch(back, xy, nm)
        for x in (sbx, neg(sbx)):
            for y in sby:
                circle(sk, (x, y, None), d)
        extrude(back, all_profiles(sk), "standoff_h", op, nm, [body])

    # cable exit notch at the bottom (shelf use)
    sk = new_sketch(back, xy, "Cable Exit Notch")
    rect(sk, (neg("cable_w / 2"), "-1 mm", None), ("cable_w / 2", "exit_h", None))
    extrude(back, [sk.profiles.item(0)], "-(back_t + 1 mm)", CUT, "Cable Exit Notch", [body])

    # probe cable clamp: rib behind the cables, two M2 x 16 screws from outside
    box(back, neg("clamp_rib_w / 2"), "clamp_y0", "-0.01 mm", "clamp_rib_w / 2", "clamp_y1", "probe_z - cable_t / 2",
        JOIN, "Clamp Rib", [body])
    cym = "((clamp_y0 + clamp_y1) / 2)"
    for nm, d, depth, start in (("Clamp Screw Holes", "m2_clear_d", "-(back_t + 1 mm)", None),
                                ("Clamp Screw Counterbores", "m2_cbore_d", "m2_cbore_depth", "-back_t")):
        sk = new_sketch(back, xy, nm)
        for x in ("clamp_screw_x", neg("clamp_screw_x")):
            circle(sk, (x, cym, None), d)
        extrude(back, all_profiles(sk), depth, CUT, nm, [body], start_expr=start)

    # soil cap screw block
    box(back, "cap_screw_x - cap_block / 2", "%s - cap_block_h" % YCAP, "-0.01 mm", "cap_screw_x + cap_block / 2", YCAP, "cap_block",
        JOIN, "Cap Screw Block", [body])
    cu = plane_y(back, YCAP, "Cap Underside")
    sk = new_sketch(back, cu, "Cap Screw Insert Hole")
    circle(sk, ("cap_screw_x", YCAP, "cap_screw_z"), "insert_hole_d")
    extrude(back, [sk.profiles.item(0)], "-(cap_block_h - 1 mm)", CUT, "Cap Screw Insert Hole", [body])


# ---------------------------------------------------------------- cable clamp bar
def build_clamp(clamp):
    zb = "(probe_z + cable_t / 2 + foam_t)"
    f = box(clamp, neg("chan_w / 2 - clamp_gap"), "clamp_y0", zb, "chan_w / 2 - clamp_gap", "clamp_y1", "cable_d - clamp_gap",
            NEW, "Clamp Bar")
    f.bodies.item(0).name = "Cable Clamp"
    pl = plane_z(clamp, "%s - 0.1 mm" % zb, "Clamp Back Face")
    sk = new_sketch(clamp, pl, "Clamp Pilots")
    for x in ("clamp_screw_x", neg("clamp_screw_x")):
        circle(sk, (x, "(clamp_y0 + clamp_y1) / 2", "%s - 0.1 mm" % zb), "m2_pilot_d")
    extrude(clamp, all_profiles(sk), "cable_d", CUT, "Clamp Pilots", [f.bodies.item(0)])


# ---------------------------------------------------------------- reference stand-ins
def build_ref(ref, v):
    hb = "hdr_board_y"
    row = "(hdr_board_z0 + hdr_board_d / 2 + %g * 2.54 mm)"         # header board hole row n of 8 is at n - 4.5
    pz0, pz1 = "probe_z - 3.8 mm", "probe_z + 3.8 mm"              # probe pins: rows 3 to 5
    esp = "(standoff_h + 10.1 mm)"                                  # main board + female headers
    items = [
        ("Header Board", neg("hdr_board_w / 2"), hb, "hdr_board_z0", "hdr_board_w / 2", "%s + 1.6 mm" % hb, "hdr_board_z0 + hdr_board_d"),
        ("Probe Header Plastic", "-20.3 mm", "%s - 2.5 mm" % hb, pz0, "20.3 mm", hb, pz1),
        ("Probe Plugs", "-20.3 mm", "%s - 16.5 mm" % hb, pz0, "20.3 mm", "%s - 2.5 mm" % hb, pz1),
        ("Mux on Sockets", "-20.3 mm", "%s + 1.6 mm" % hb, row % -0.5 + " - 8.9 mm", "20.3 mm", "%s + 14.1 mm" % hb, row % -0.5 + " + 8.9 mm"),
        ("Harness Wires", "-10 mm", "%s + 1.6 mm" % hb, row % 3.5 + " - 0.8 mm", "9.7 mm", "board_y0", row % 3.5 + " + 0.8 mm"),
        ("Probe Cables", "-20.3 mm", "0 mm", "probe_z - cable_t / 2", "20.3 mm", "%s - 16.5 mm" % hb, "probe_z + cable_t / 2"),
        ("Main Board", neg("board_w / 2"), "board_y0", "standoff_h", "board_w / 2", "board_y0 + board_h", "standoff_h + 1.6 mm"),
        ("ESP32", "-13 mm", "board_y0 + 3.3 mm", esp, "13 mm", "board_y0 + 58.3 mm", "%s + 5.1 mm" % esp),
        ("USB Plug", "-5.5 mm", "board_y0 - 16.7 mm", "%s - 0.4 mm" % esp, "5.5 mm", "board_y0 + 2.8 mm", "%s + 6.6 mm" % esp),
        ("SHT31", "sht_x - 6.25 mm", "wall + sht_post_h", "sht_z - 5.6 mm", "sht_x + 6.25 mm", "wall + sht_post_h + 1.6 mm", "sht_z + 5.6 mm"),
        ("SHT31 Plugs", "sht_pin_x - 1.27 mm", "wall + sht_post_h + 4.1 mm", "sht_z - 5.1 mm", "sht_pin_x + 1.27 mm", "wall + sht_post_h + 18.1 mm", "sht_z + 5.1 mm"),
        ("SHT31 Spare Pins", "sht_x - 6.25 mm", "wall + sht_post_h + 1.6 mm", "sht_z - 4.7 mm", "sht_x - 4 mm", "wall + sht_post_h + 10.1 mm", "sht_z + 0.4 mm"),
        ("OLED Board", "-13.65 mm", "%s - 13.9 mm" % PCY, "%s - 1.6 mm" % OLED_ZB, "13.65 mm", "%s + 13.9 mm" % PCY, OLED_ZB),
        ("OLED Header Pins", "-6.4 mm", "%s + 13.9 mm - 2.8 mm" % PCY, "%s - 1.6 mm - oled_pin_len" % OLED_ZB,
         "6.4 mm", "%s + 13.9 mm - 0.3 mm" % PCY, "%s - 1.6 mm" % OLED_ZB),
        ("Button Nut", "button_x - button_nut / 2", "%s - button_nut_t" % YCAP, "button_z - button_nut / 2",
         "button_x + button_nut / 2", YCAP, "button_z + button_nut / 2"),
        ("Button Body", "button_x - button_body_d / 2", "%s - button_body_len" % YTOP, "button_z - button_body_d / 2",
         "button_x + button_body_d / 2", "%s - button_nut_t" % YCAP, "button_z + button_body_d / 2"),
        ("Button Lugs", "button_x - button_body_d / 2", "%s - button_body_len - button_lugs" % YTOP, "button_z - button_body_d / 2",
         "button_x + button_body_d / 2", "%s - button_body_len" % YTOP, "button_z + button_body_d / 2"),
    ]
    left = ev("light_x") < 0
    vx0, vx1 = ("light_x + veml_hole_x - 14.2 mm", "light_x + veml_hole_x + 2.1 mm") if left else ("light_x - veml_hole_x - 2.1 mm", "light_x - veml_hole_x + 14.2 mm")
    items.append(("VEML7700", vx0, "%s - veml_post_h - 1.6 mm" % YCAP, "light_z - 7.4 mm", vx1, "%s - veml_post_h" % YCAP, "light_z + 9.2 mm"))
    for it in items:
        ref_box(ref, *it)
