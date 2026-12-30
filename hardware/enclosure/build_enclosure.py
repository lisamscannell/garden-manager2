"""ESPlants hub enclosure, table-top version: a round flowerpot on a louvered saucer.

Run inside Fusion (through its MCP server's script runner, or Scripts and Add-Ins).
It opens a new design and builds everything from user parameters.

Y is up and is the pot's axis; the front (screen) faces +Z, the cables leave at -Z.
Every sketch point is dimensioned from the sketch origin with an expression, so the
model follows Modify > Change Parameters. Two limits:
  - a position dimension keeps its side of the origin (it is written as abs(...)),
    so a parameter can't move a feature across the axis;
  - the VEML7700 board is turned for the side the light window is on when the
    script runs (rerun the script if the window moves to the other side).

Printed parts (components): Pot, Base, Saucer, Soil Cap, Cable Clamp.
Both circuit boards stand on the base, so they are wired in the open; the pot is
then lowered over them. "Electronics (reference)" holds stand-in boxes for
collision checks; it is not printed.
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
    ("saucer_r", "54 mm", "Saucer outer radius"),
    ("blade_n", "3", "Louver blades in the saucer"),
    ("blade_t", "1.6 mm", "Louver blade thickness (vertical)"),
    ("blade_depth", "4 mm", "Louver blade depth (radial)"),
    ("blade_drop", "4 mm", "Blade inner edge above its outer edge: equal to the depth = 45 deg"),
    ("post_n", "10", "Posts holding the blades, all the way around"),
    ("post_w", "3 mm", "Post size"),
    # base and pot
    ("base_r", "52 mm", "Base outer radius: covers the louvers' inner edge and rests on their posts"),
    ("base_t", "3 mm", "Base plate thickness, between the saucer and the pot"),
    ("body_h", "78 mm", "Pot body height, base to rim"),
    ("r_bot", "48 mm", "Pot outer radius at the base: the main board's corners (43 mm out) pass through when the pot is lowered"),
    ("r_top", "56 mm", "Pot outer radius under the rim"),
    ("rim_h", "22 mm", "Rim band height"),
    ("rim_out", "4 mm", "Rim stands proud of the body by this much"),
    # ---- soil cap ----
    ("cap_t", "3 mm", "Soil cap thickness"),
    ("cap_recess", "3 mm", "Soil cap sits this far below the rim top"),
    ("ledge_w", "2 mm", "Soil cap ledge width (45 deg underside)"),
    ("light_d", "8 mm", "Light sensor window diameter"),
    ("button_d", "12.2 mm", "Panel-mount button hole, best on the button test (11.7 mm thread)"),
    ("button_x", "25 mm", "Button center, right of center; the light window mirrors it"),
    ("light_x", "-button_x", "Light window center: mirrors the button"),
    ("cap_screw_x", "51 mm", "Cap screws, left and right of center, in line with the button and the light window"),
    ("cap_block", "10 mm", "Cap screw block width in the rim"),
    ("cap_block_h", "9 mm", "Cap screw block height under the cap, before its 45 deg underside"),
    # ---- screws ----
    ("insert_hole_d", "4.2 mm", "M3 heat-set insert hole, best on the coupon"),
    ("insert_depth", "7 mm", "Insert hole depth (M3 x 5 insert)"),
    ("screw_clear_d", "3.4 mm", "M3 clearance hole"),
    ("cbore_d", "6.5 mm", "Counterbore for M3 button heads"),
    ("cbore_depth", "1.8 mm", "Counterbore depth"),
    ("m2_pilot_d", "1.8 mm", "Best on the coupon: pilot for an M2 machine screw cutting its own thread in the plastic"),
    ("foot_x", "36 mm", "Case screws, left/right: M3 x 16 up through saucer and base into the pot"),
    ("foot_z", "18 mm", "Case screws, front/back: beside the boards"),
    ("foot_d", "10 mm", "Saucer pillar diameter around each case screw"),
    ("foot_head_y", "12 mm", "Case screw heads sit this high inside the pillars"),
    ("foot_block", "8 mm", "Pot screw block width and height"),
    # ---- probe header board, standing on edge, pins to the back ----
    ("hdr_board_w", "58 mm", "Header board width (3x16 probe headers on the back, mux on the front)"),
    ("hdr_board_d", "21 mm", "Header board height as it stands: 8 hole rows, row 8 (wires to the main board) at the top"),
    ("hdr_z", "29.5 mm", "Header board's pin face, behind the axis"),
    ("hdr_y0", "saucer_h + base_t + 0.5 mm", "Header board bottom edge"),
    ("hdr_cy", "hdr_y0 + hdr_board_d / 2", "Header board center height"),
    ("probe_y", "hdr_cy - 1.27 mm", "Probe pins' middle row (hole row 4 of 8)"),
    ("hdr_hole_x", "10.5 * 2.54 mm", "Header board holes, left/right: columns 1 and 22"),
    ("hdr_hole_dy", "2.5 * 2.54 mm", "Header board holes above/below its center: rows 7 and 2 (only the upper pair is screwed)"),
    ("hdr_pad_d", "7 mm", "Pads the header board rests on"),
    ("hdr_pad_h", "3 mm", "Pads hold the board this far off its uprights, clear of solder joints"),
    ("up_x0", "21 mm", "Uprights, inner side: clear of the mux"),
    ("up_t", "10 mm", "Uprights, front to back"),
    ("end_pin_x", "9.5 * 2.54 mm", "3V3 in and out header pins on the mux side, left/right: columns 2 and 21, in the probe pins' middle row"),
    ("end_gap", "1.2 mm", "Room around those connectors in the uprights' notches"),
    ("lip_h", "2 mm", "Lip behind the header board's bottom edge"),
    # ---- main board, lying flat, USB to the back ----
    ("board_w", "50 mm", "Main protoboard width (50 x 70 board, used uncut)"),
    ("board_l", "70 mm", "Main protoboard length, front to back"),
    ("board_hole_inset", "2 mm", "Main protoboard corner hole from each edge (its own 2 mm holes)"),
    ("board_y", "hdr_y0 + hdr_board_d + 15 mm", "Main board underside: room for the wires from the header board"),
    ("post_d", "8 mm", "Front main board posts"),
    ("m2_insert_d", "2.8 mm", "M2 heat-set insert hole, tested best (Kadrick M2 x 3: 3.0 at the top, 2.7 at the bottom)"),
    ("m2_insert_depth", "4.5 mm", "M2 x 3 insert, M2 x 4 screw through the 1.6 mm board"),
    ("arm_x0", "19.5 mm", "Rear main board arms, inner side: 2 mm of wall around the insert hole"),
    ("arm_w", "7 mm", "Rear main board arm width"),
    # ---- openings in the back ----
    ("slot_w", "46 mm", "Probe slot width: 3x16 plugs (41) plus room"),
    ("slot_h", "12 mm", "Probe slot height (plugs 7.6)"),
    ("usb_w", "16 mm", "USB hole width: the cable's plug body has to pass (its size is assumed)"),
    ("usb_h", "12 mm", "USB hole height"),
    ("usb_y", "board_y + 13.2 mm", "USB hole center: ESP32 on its sockets"),
    # ---- cable clamp on the base, behind the pot ----
    ("jaw_z0", "50 mm", "Clamp front face, behind the axis"),
    ("jaw_z1", "58 mm", "Clamp back face, behind the axis"),
    ("jaw_y", "27.5 mm", "Cables rest at this height: just under the plugs, so a plug slides out over it"),
    ("jaw_w", "64 mm", "Clamp width"),
    ("jaw_pad_x", "23 mm", "Clamp end pads start here, beside the cable row"),
    ("jaw_pad_h", "3 mm", "End pads above the cable rest"),
    ("jaw_screw_x", "27.5 mm", "Clamp screws, left/right"),
    ("bar_t", "4 mm", "Clamp bar thickness"),
    ("cable_t", "3 mm", "Flat servo cable width, standing on edge"),
    ("foam_t", "1 mm", "Foam or felt under the clamp bar, compressed"),
    # ---- OLED: layout from the test frame (build_oled_frame.py), settled by test prints ----
    ("oled_glass_w", "26.7 mm", "OLED glass width (common 0.96 in panel)"),
    ("oled_glass_h", "19.26 mm", "OLED glass height (standard panel; not measured)"),
    ("oled_glass_top_gap", "4 mm", "Board's top (pin) edge to the top of the glass (measured)"),
    ("oled_va_w", "23.74 mm", "OLED viewing area width"),
    ("oled_va_h", "12.86 mm", "OLED viewing area height"),
    ("oled_va_dy", "2 mm", "Viewing area center above the glass center (test frame)"),
    ("oled_y", "80 mm", "OLED glass center height above the saucer's foot"),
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
    ("oled_face_z", "48.4 mm", "OLED glass front face distance from the axis"),
    ("oled_win_taper", "45 deg", "Window bevel; 45 deg so the window's top face prints without sagging"),
    # ---- sensors ----
    ("veml_hole_pitch", "11 mm", "VEML7700 hole spacing (measured)"),
    ("veml_hole_x", "5.6 mm", "VEML7700: sensor to hole column (corrected after the first print)"),
    ("veml_hole_y0", "5.2 mm", "VEML7700: sensor to first hole, across the board"),
    ("veml_post_h", "2 mm", "VEML7700 posts under the cap"),
    ("sht_x", "-5.1 mm", "SHT31 board center, left/right (puts its pins on the center line)"),
    ("sht_z", "10 mm", "SHT31 board center, in front of the axis"),
    ("sht_post_h", "5 mm", "SHT31 post height above the saucer floor: the header pins (8.5 above the board) end 2.9 mm under the base"),
    ("sht_slot_w", "4 mm", "Slot in the base for the SHT31's four female plugs, left/right (plugs 2.5)"),
    ("sht_slot_l", "12 mm", "SHT31 plug slot, front to back (four plugs 10.2)"),
    # ---- stand-ins (reference only) ----
    ("button_body_d", "11.7 mm", "Button threaded body diameter (measured)"),
    ("button_body_len", "16.5 mm", "Button threaded body length below the cap's top face (measured)"),
    ("button_nut", "16 mm", "Button nut across corners (typical; reference only)"),
    ("button_nut_t", "2 mm", "Button nut thickness (reference only)"),
    ("button_lugs", "6 mm", "Solder lugs and wire bends below the body (assumed; reference only)"),
    ("oled_pin_len", "8.5 mm", "OLED header pins behind its board (reference only)"),
]

# frequently used heights
Y0 = "(saucer_h + base_t)"                                   # pot bottom, base top
Y1 = "(saucer_h + base_t + body_h)"                          # rim bottom
Y2 = "(saucer_h + base_t + body_h + rim_h)"                  # rim top
RR = "(r_top + rim_out)"                                     # rim outer radius
YCAP = "(%s - cap_recess - cap_t)" % Y2                      # soil cap underside
YTOP = "(%s - cap_recess)" % Y2                              # soil cap top
PCY = "(oled_y - oled_glass_dy)"                             # OLED board center height
OLED_ZB = "(oled_face_z - oled_relief)"                      # OLED pad back face = board front face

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
    inp.setAngleExtent(False, VI("360 deg"))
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


def clip_and_join(comp, body, parts, name):
    """Clip bodies to the pot's outer shape (the pot profile revolved again), then join them to the pot."""
    tool = revolve(comp, comp.sketches.itemByName("Pot Profile").profiles.item(0), NEW, name + " Tool").bodies.item(0)
    cb = comp.features.combineFeatures
    tools = adsk.core.ObjectCollection.create()
    tools.add(tool)
    for i, b in enumerate(parts):
        ci = cb.createInput(b, tools)
        ci.operation = adsk.fusion.FeatureOperations.IntersectFeatureOperation
        ci.isKeepToolBodies = i < len(parts) - 1
        cb.add(ci).name = "Clip " + name
    tools = adsk.core.ObjectCollection.create()
    for b in parts:
        tools.add(b)
    ci = cb.createInput(body, tools)
    ci.operation = JOIN
    cb.add(ci).name = "Join " + name


def feet():
    return [(x, z) for x in ("foot_x", neg("foot_x")) for z in ("foot_z", neg("foot_z"))]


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
    base = new_comp("Base")
    sau = new_comp("Saucer")
    cap = new_comp("Soil Cap")
    clamp = new_comp("Cable Clamp")
    ref = new_comp("Electronics (reference)")

    build_pot(pot, v)
    build_base(base)
    build_saucer(sau)
    build_cap(cap)
    build_clamp(clamp)
    build_ref(ref)

    # ---- report ----
    for comp in (pot, base, sau, cap, clamp):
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
    polyline(sk, [("0 mm", Y0, None), ("r_bot", Y0, None), ("r_top", Y1, None),
                  (RR, Y1, None), (RR, Y2, None), ("0 mm", Y2, None)])
    body = revolve(pot, sk.profiles.item(0), NEW, "Pot Revolve").bodies.item(0)
    body.name = "Pot"
    y0, y1, y2 = ev(Y0), ev(Y1), ev(Y2)

    # 45 deg collar under the rim: no overhang when printed upright
    edges = adsk.core.ObjectCollection.create()
    for e in body.edges:
        g = e.geometry
        if isinstance(g, (adsk.core.Arc3D, adsk.core.Circle3D)) and abs(g.radius - v["r_top"]) < 1e-4 and abs(g.center.y - y1) < 1e-4:
            edges.add(e)
    ch = pot.features.chamferFeatures
    ci = ch.createInput2()
    ci.chamferEdgeSets.addEqualDistanceChamferEdgeSet(edges, VI("rim_out - 0.01 mm"), False)
    ch.add(ci).name = "Rim Collar"

    # shell: open bottom (the base closes it) and open top (the soil cap closes it)
    rem = adsk.core.ObjectCollection.create()
    for f in body.faces:
        if isinstance(f.geometry, adsk.core.Plane) and min(abs(f.centroid.y - y0), abs(f.centroid.y - y2)) < 1e-6:
            rem.add(f)
    si = pot.features.shellFeatures.createInput(rem, False)
    si.insideThickness = VI("wall")
    pot.features.shellFeatures.add(si).name = "Pot Shell"

    # case screw blocks at the bottom, out to the wall
    floor = plane_y(pot, Y0, "Pot Bottom")
    big = "(%s + 5 mm)" % RR
    sk = new_sketch(pot, floor, "Case Screw Blocks")
    for x, z in feet():
        s = neg if x.startswith("-") else (lambda e: e)
        rect(sk, (s("foot_x - foot_block / 2"), None, "%s - foot_block / 2" % z), (s(big), None, "%s + foot_block / 2" % z))
    blocks = extrude(pot, all_profiles(sk), "foot_block", NEW, "Case Screw Blocks").bodies
    clip_and_join(pot, body, [blocks.item(i) for i in range(blocks.count)], "Case Screw Blocks")
    sk = new_sketch(pot, floor, "Case Insert Holes")
    for x, z in feet():
        circle(sk, (x, None, z), "insert_hole_d")
    extrude(pot, all_profiles(sk), "insert_depth", CUT, "Case Insert Holes", [body])

    # soil cap ledge inside the rim (45 deg underside)
    sk = new_sketch(pot, xy, "Cap Ledge Profile")
    ri = "(%s - wall)" % RR
    polyline(sk, [("%s + 0.5 mm" % ri, YCAP, None), ("%s - ledge_w" % ri, YCAP, None),
                  ("%s + 0.5 mm" % ri, "%s - ledge_w - 0.5 mm" % YCAP, None)])
    revolve(pot, sk.profiles.item(0), JOIN, "Cap Ledge", [body])

    # cap screw blocks left and right in the rim, 45 deg underside
    sk = new_sketch(pot, xy, "Cap Screw Blocks")
    xi = "(cap_screw_x - 4 mm)"
    for s in (lambda e: e, neg):
        polyline(sk, [(s(xi), YCAP, None), (s(big), YCAP, None),
                      (s(big), "%s - cap_block_h - (%s - %s)" % (YCAP, big, xi), None), (s(xi), "%s - cap_block_h" % YCAP, None)])
    blocks = extrude(pot, all_profiles(sk), "cap_block", NEW, "Cap Screw Blocks", symmetric=True).bodies
    clip_and_join(pot, body, [blocks.item(i) for i in range(blocks.count)], "Cap Screw Blocks")
    cu = plane_y(pot, YCAP, "Cap Underside")
    sk = new_sketch(pot, cu, "Cap Insert Holes")
    for x in ("cap_screw_x", neg("cap_screw_x")):
        circle(sk, (x, YCAP, "0 mm"), "insert_hole_d")
    extrude(pot, all_profiles(sk), "-insert_depth", CUT, "Cap Insert Holes", [body])

    # back openings: probe plugs and the USB plug
    zb = neg(big)
    box(pot, neg("slot_w / 2"), "probe_y - slot_h / 2", zb, "slot_w / 2", "probe_y + slot_h / 2", "-20 mm", CUT, "Probe Slot", [body])
    box(pot, neg("usb_w / 2"), "usb_y - usb_h / 2", zb, "usb_w / 2", "usb_y + usb_h / 2", "-20 mm", CUT, "USB Hole", [body])

    # OLED pad: a flat land inside the wall, its underside sloped 45 deg so it prints upright
    sk = new_sketch(pot, pot.yZConstructionPlane, "OLED Pad Profile")
    # up through the rim collar, not just to the board's edge, so the window's
    # 45 deg bevel always cuts into solid
    y_hi = "(%s + rim_out)" % Y1
    y_lo = "(%s - oled_pcb_h / 2 - 0.5 mm)" % PCY
    zf = "(oled_face_z + 10 mm)"
    polyline(sk, [(None, y_hi, OLED_ZB), (None, y_lo, OLED_ZB),
                  (None, "%s - (%s - %s)" % (y_lo, zf, OLED_ZB), zf), (None, y_hi, zf)])
    # as wide as the window's bevel gets (45 deg over its 12 mm cut), so the bevel never reaches the thin shell
    pad = extrude(pot, [sk.profiles.item(0)], "oled_va_w + 2 * oled_win_margin + 24 mm", NEW, "OLED Pad", symmetric=True).bodies.item(0)
    clip_and_join(pot, body, [pad], "OLED Pad")
    # plus-shaped relief: a band across the board for the glass, and a slot up and
    # down through the pad's edges for the ribbon and pins; the four corners left are the seats
    box(pot, neg("oled_pcb_w / 2 + clearance"), "oled_y - oled_glass_h / 2 - oled_glass_slack", OLED_ZB,
        "oled_pcb_w / 2 + clearance", "oled_y + oled_glass_h / 2 + oled_glass_slack", "oled_face_z", CUT, "OLED Glass Band", [body])
    box(pot, neg("oled_slot_w / 2"), y_lo, OLED_ZB, "oled_slot_w / 2", y_hi, "oled_face_z", CUT, "OLED Ribbon and Pin Slots", [body])
    box(pot, neg("oled_slot_w / 2"), "oled_y + oled_glass_h / 2 + oled_glass_slack", "oled_face_z",
        "oled_slot_w / 2", y_hi, "oled_face_z + oled_pin_slot_extra", CUT, "OLED Pin Slot Extra Depth", [body])
    bpl = plane_z(pot, OLED_ZB, "OLED Board Face")
    sk = new_sketch(pot, bpl, "OLED Screw Pilots")
    for x in ("oled_hole_px / 2", neg("oled_hole_px / 2")):
        for y in ("%s + oled_hole_py / 2" % PCY, "%s - oled_hole_py / 2" % PCY):
            circle(sk, (x, y, OLED_ZB), "m2_pilot_d")
    extrude(pot, all_profiles(sk), "oled_screw_depth", CUT, "OLED Screw Pilots", [body])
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


# ---------------------------------------------------------------- base
def build_base(base):
    under = plane_y(base, "saucer_h", "Base Underside")
    sk = new_sketch(base, under, "Base Disc")
    circle(sk, ("0 mm", None, "0 mm"), "2 * base_r")
    body = extrude(base, all_profiles(sk), "base_t", NEW, "Base Disc").bodies.item(0)
    body.name = "Base"
    # tongue out to the cable clamp
    box(base, neg("jaw_w / 2"), "saucer_h", "-jaw_z1", "jaw_w / 2", Y0, "-20 mm", JOIN, "Clamp Tongue", [body])
    box(base, neg("jaw_w / 2"), "saucer_h", "-jaw_z1", "jaw_w / 2", "jaw_y", "-jaw_z0", JOIN, "Clamp Lower Jaw", [body])
    for nm, s in (("Right", lambda e: e), ("Left", neg)):
        box(base, s("jaw_pad_x"), "jaw_y - 1 mm", "-jaw_z1", s("jaw_w / 2"), "jaw_y + jaw_pad_h", "-jaw_z0", JOIN, "Clamp Pad " + nm, [body])
    jt = plane_y(base, "jaw_y + jaw_pad_h", "Clamp Pad Top")
    sk = new_sketch(base, jt, "Clamp Insert Holes")
    for x in ("jaw_screw_x", neg("jaw_screw_x")):
        circle(sk, (x, None, "-(jaw_z0 + jaw_z1) / 2"), "insert_hole_d")
    extrude(base, all_profiles(sk), "-(insert_depth + 1 mm)", CUT, "Clamp Insert Holes", [body])

    # uprights: header board on their back (3 mm pads), main board's back corners on top.
    # The arm over the header board is 45 deg underneath and stops at x = 26.5, inside
    # the pot's opening when the pot is lowered.
    zu = "(hdr_z - 1.6 mm - hdr_pad_h)"                      # upright back face, behind the axis
    for nm, s in (("Right", lambda e: e), ("Left", neg)):
        box(base, s("up_x0"), "saucer_h + 1 mm", "-%s" % zu, s("up_x0 + 9.2 mm"), "board_y - 4 mm", "-(%s - up_t)" % zu, JOIN, "Upright " + nm, [body])
        pl = base.constructionPlanes.createInput()
        pl.setByOffset(base.yZConstructionPlane, VI(s("arm_x0")))
        pl = base.constructionPlanes.add(pl)
        pl.name = "Arm Plane " + nm
        pl.isLightBulbOn = False
        sk = new_sketch(base, pl, "Arm " + nm)
        za = "(board_l / 2 + 0.9 mm)"
        ya = "(hdr_y0 + hdr_board_d - 1.5 mm)"
        x = s("arm_x0")
        # only the arm touches the main board; the upright stops 4 mm lower, clear of the
        # solder joints at the end of the board's buses (row 18)
        polyline(sk, [(x, ya, "-(%s - 1 mm)" % zu), (x, "%s + (%s - %s) + 1 mm" % (ya, za, zu), "-%s" % za),
                      (x, "board_y", "-%s" % za), (x, "board_y", "-(%s - 4 mm)" % zu), (x, ya, "-(%s - 4 mm)" % zu)])
        extrude(base, [sk.profiles.item(0)], s("arm_w"), JOIN, "Arm " + nm, [body])
    pz = plane_z(base, "-(hdr_z - 1.6 mm)", "Header Board Front Face")
    zf = "-(hdr_z - 1.6 mm)"
    sk = new_sketch(base, pz, "Header Pads")
    for x in ("hdr_hole_x", neg("hdr_hole_x")):
        for y in ("hdr_cy + hdr_hole_dy", "hdr_cy - hdr_hole_dy"):
            circle(sk, (x, y, zf), "hdr_pad_d")
    extrude(base, all_profiles(sk), "hdr_pad_h + 0.5 mm", JOIN, "Header Pads", [body])
    sk = new_sketch(base, pz, "Header Insert Holes")
    for x in ("hdr_hole_x", neg("hdr_hole_x")):
        circle(sk, (x, "hdr_cy + hdr_hole_dy", zf), "insert_hole_d")
    extrude(base, all_profiles(sk), "insert_depth + 1 mm", CUT, "Header Insert Holes", [body])
    # notches for the 3V3 in and out connectors, open toward the mux; the top slopes 45 deg to print without support
    sk = new_sketch(base, pz, "Connector Notches")
    xi, xo = "(up_x0 - 0.5 mm)", "(end_pin_x + 1.27 mm + end_gap)"
    ylo, yhi = "(probe_y - 1.27 mm - end_gap)", "(probe_y + 1.27 mm + end_gap)"
    for s in (lambda e: e, neg):
        polyline(sk, [(s(xi), ylo, zf), (s(xo), ylo, zf), (s(xo), yhi, zf),
                      (s(xi), "%s + %s - %s" % (yhi, xo, xi), zf)])
    extrude(base, all_profiles(sk), "hdr_pad_h + up_t + 1 mm", CUT, "Connector Notches", [body])
    # lip behind the board's bottom corners: the board drops in behind it, the two upper screws do the rest
    for nm, s in (("Right", lambda e: e), ("Left", neg)):
        box(base, s("hdr_board_w / 2 - 6 mm"), "saucer_h + 1 mm", "-(hdr_z + clearance + 2 mm)", s("hdr_board_w / 2"),
            "hdr_y0 + lip_h", "-(hdr_z + clearance)", JOIN, "Header Lip " + nm, [body])

    # front main board posts, then M2 insert holes at all four corners
    top = plane_y(base, Y0, "Base Top")
    bx, bz = "(board_w / 2 - board_hole_inset)", "(board_l / 2 - board_hole_inset)"
    sk = new_sketch(base, top, "Main Board Posts")
    for x in (bx, neg(bx)):
        circle(sk, (x, None, bz), "post_d")
    extrude(base, all_profiles(sk), "board_y - %s" % Y0, JOIN, "Main Board Posts", [body])
    bt = plane_y(base, "board_y", "Main Board Underside")
    sk = new_sketch(base, bt, "Main Board Insert Holes")
    for x in (bx, neg(bx)):
        for z in (bz, neg(bz)):
            circle(sk, (x, None, z), "m2_insert_d")
    extrude(base, all_profiles(sk), "-m2_insert_depth", CUT, "Main Board Insert Holes", [body])

    # case screws and the SHT31's plug slot
    sk = new_sketch(base, under, "Case Screw Holes")
    for x, z in feet():
        circle(sk, (x, None, z), "screw_clear_d")
    extrude(base, all_profiles(sk), "base_t", CUT, "Case Screw Holes", [body])
    sk = new_sketch(base, under, "SHT31 Plug Slot")
    rect(sk, (neg("sht_slot_w / 2"), None, "sht_z - sht_slot_l / 2"), ("sht_slot_w / 2", None, "sht_z + sht_slot_l / 2"))
    extrude(base, [sk.profiles.item(0)], "base_t", CUT, "SHT31 Plug Slot", [body])


# ---------------------------------------------------------------- saucer
def build_saucer(sau):
    xy, xz = sau.xYConstructionPlane, sau.xZConstructionPlane
    sk = new_sketch(sau, xy, "Saucer Floor Profile")
    polyline(sk, [("0 mm", "0 mm", None), ("saucer_r - 0.1 mm", "0 mm", None),
                  ("saucer_r - 0.1 mm", "wall", None), ("0 mm", "wall", None)])
    body = revolve(sau, sk.profiles.item(0), NEW, "Saucer Floor").bodies.item(0)
    body.name = "Saucer"

    # posts first, patterned around the axis; the blades then join onto them
    sk = new_sketch(sau, xz, "Louver Post")
    rc = "(saucer_r - post_w / 2 - 0.5 mm)"
    rect(sk, (neg("post_w / 2"), None, "%s - post_w / 2" % rc), ("post_w / 2", None, "%s + post_w / 2" % rc))
    post = extrude(sau, [sk.profiles.item(0)], "saucer_h", JOIN, "Louver Post", [body])
    ents = adsk.core.ObjectCollection.create()
    ents.add(post)
    cp = sau.features.circularPatternFeatures
    cpi = cp.createInput(ents, sau.yConstructionAxis)
    cpi.quantity = VI("post_n")
    cpi.totalAngle = VI("360 deg")
    cp.add(cpi).name = "Louver Posts"

    # louver blades: sloped rings, inner edge higher than outer, patterned up the saucer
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

    # pillars: the case screws' heads sit up inside them
    for nm, d, h, op in (("Pillars", "foot_d", "saucer_h", JOIN), ("Pillar Screw Holes", "screw_clear_d", "saucer_h", CUT),
                         ("Pillar Head Bores", "cbore_d", "foot_head_y", CUT)):
        sk = new_sketch(sau, xz, nm)
        for x, z in feet():
            circle(sk, (x, None, z), d)
        extrude(sau, all_profiles(sk), h, op, nm, [body])

    # SHT31 on a post, its header pins under the base's slot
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
def build_cap(cap):
    cpl = plane_y(cap, YCAP, "Cap Plane")
    sk = new_sketch(cap, cpl, "Cap Outline")
    circle(sk, ("0 mm", YCAP, "0 mm"), "2 * (%s - wall - clearance)" % RR)
    body = extrude(cap, all_profiles(sk), "cap_t", NEW, "Cap").bodies.item(0)
    body.name = "Soil Cap"
    sk = new_sketch(cap, cpl, "Cap Holes")
    circle(sk, ("light_x", YCAP, "0 mm"), "light_d")
    circle(sk, ("button_x", YCAP, "0 mm"), "button_d")
    for x in ("cap_screw_x", neg("cap_screw_x")):
        circle(sk, (x, YCAP, "0 mm"), "screw_clear_d")
    extrude(cap, all_profiles(sk), "cap_t + 1 mm", CUT, "Light Window, Button and Screw Holes", [body])
    top = plane_y(cap, YTOP, "Cap Top")
    sk = new_sketch(cap, top, "Cap Screw Counterbores")
    for x in ("cap_screw_x", neg("cap_screw_x")):
        circle(sk, (x, YTOP, "0 mm"), "cbore_d")
    extrude(cap, all_profiles(sk), "-cbore_depth", CUT, "Cap Screw Counterbores", [body])
    # VEML7700 posts under the light window; the board's hole edge faces the center line
    hx = "light_x + veml_hole_x" if ev("light_x") < 0 else "light_x - veml_hole_x"
    hz = ["-veml_hole_y0", "veml_hole_pitch - veml_hole_y0"]
    sk = new_sketch(cap, cpl, "VEML Posts")
    for z in hz:
        circle(sk, (hx, YCAP, z), "5 mm")
    extrude(cap, all_profiles(sk), "-veml_post_h", JOIN, "VEML Posts", [body])
    sk = new_sketch(cap, cpl, "VEML Pilots")
    for z in hz:
        circle(sk, (hx, YCAP, z), "m2_pilot_d")
    extrude(cap, all_profiles(sk), "-(veml_post_h + 2 mm)", CUT, "VEML Pilots", [body], start_expr="2 mm")


# ---------------------------------------------------------------- cable clamp bar
BAR_Y = "(jaw_y + cable_t + foam_t)"


def build_clamp(clamp):
    pl = plane_y(clamp, BAR_Y, "Bar Underside")
    sk = new_sketch(clamp, pl, "Clamp Bar")
    rect(sk, (neg("jaw_w / 2"), None, "-jaw_z1"), ("jaw_w / 2", None, "-jaw_z0"))
    body = extrude(clamp, [sk.profiles.item(0)], "bar_t", NEW, "Clamp Bar").bodies.item(0)
    body.name = "Cable Clamp"
    top = plane_y(clamp, "%s + bar_t" % BAR_Y, "Bar Top")
    for nm, d, h in (("Clamp Screw Holes", "screw_clear_d", "-bar_t"), ("Clamp Counterbores", "cbore_d", "-cbore_depth")):
        sk = new_sketch(clamp, top, nm)
        for x in ("jaw_screw_x", neg("jaw_screw_x")):
            circle(sk, (x, None, "-(jaw_z0 + jaw_z1) / 2"), d)
        extrude(clamp, all_profiles(sk), h, CUT, nm, [body])


# ---------------------------------------------------------------- reference stand-ins
def build_ref(ref):
    b, f = "-hdr_z", "-(hdr_z - 1.6 mm)"                     # header board's pin face and mux face
    esp = "(board_y + 10.1 mm)"                               # main board + female headers
    p0, p1 = "probe_y - 3.8 mm", "probe_y + 3.8 mm"          # probe pins: rows 3 to 5
    w, sy = "20.3 mm", "wall + sht_post_h"
    items = [
        ("Header Board", neg("hdr_board_w / 2"), "hdr_y0", b, "hdr_board_w / 2", "hdr_y0 + hdr_board_d", f),
        ("Probe Header Plastic", neg(w), p0, "-(hdr_z + 2.5 mm)", w, p1, b),
        ("Probe Plugs", neg(w), p0, "-(hdr_z + 16.5 mm)", w, p1, "-(hdr_z + 2.5 mm)"),
        ("Probe Cables", neg(w), "jaw_y", "-jaw_z1", w, "jaw_y + cable_t", "-jaw_z0"),
        ("Mux on Sockets", neg(w), "hdr_cy - 1.27 mm - 8.9 mm", f, w, "hdr_cy - 1.27 mm + 8.9 mm", "-(hdr_z - 14.1 mm)"),
        ("Header Screw Right", "hdr_hole_x - 2.85 mm", "hdr_cy + hdr_hole_dy - 2.85 mm", "-(hdr_z + 1.7 mm)", "hdr_hole_x + 2.85 mm", "hdr_cy + hdr_hole_dy + 2.85 mm", b),
        ("Header Screw Left", "-(hdr_hole_x + 2.85 mm)", "hdr_cy + hdr_hole_dy - 2.85 mm", "-(hdr_z + 1.7 mm)", "-(hdr_hole_x - 2.85 mm)", "hdr_cy + hdr_hole_dy + 2.85 mm", b),
        ("3V3 Plug Right", "end_pin_x - 1.27 mm", "probe_y - 1.27 mm", f, "end_pin_x + 1.27 mm", "probe_y + 1.27 mm", "-(hdr_z - 18.1 mm)"),
        ("3V3 Plug Left", "-(end_pin_x + 1.27 mm)", "probe_y - 1.27 mm", f, "-(end_pin_x - 1.27 mm)", "probe_y + 1.27 mm", "-(hdr_z - 18.1 mm)"),
        ("Mux VCC Plug", "5.08 mm", "hdr_cy + 3 * 2.54 mm + 0.05 mm", f, "7.62 mm", "hdr_cy + 4 * 2.54 mm", "-(hdr_z - 18.1 mm)"),
        ("Main Board", neg("board_w / 2"), "board_y", neg("board_l / 2"), "board_w / 2", "board_y + 1.6 mm", "board_l / 2"),
        ("ESP32", "-13 mm", esp, "-(board_l / 2 - 3.3 mm)", "13 mm", "%s + 5.1 mm" % esp, "58.3 mm - board_l / 2"),
        ("USB Plug", "-5.5 mm", "%s - 0.4 mm" % esp, "-(board_l / 2 + 25 mm)", "5.5 mm", "%s + 6.6 mm" % esp, "-(board_l / 2 - 2.8 mm)"),
        ("SHT31", "sht_x - 6.25 mm", sy, "sht_z - 5.6 mm", "sht_x + 6.25 mm", "%s + 1.6 mm" % sy, "sht_z + 5.6 mm"),
        ("SHT31 Plugs", "-1.27 mm", "%s + 4.1 mm" % sy, "sht_z - 5.1 mm", "1.27 mm", "%s + 18.1 mm" % sy, "sht_z + 5.1 mm"),
        ("SHT31 Spare Pins", "sht_x - 6.25 mm", "%s + 1.6 mm" % sy, "sht_z - 4.7 mm", "sht_x - 4 mm", "%s + 10.1 mm" % sy, "sht_z + 0.4 mm"),
        ("OLED Board", "-13.65 mm", "%s - 13.9 mm" % PCY, "%s - 1.6 mm" % OLED_ZB, "13.65 mm", "%s + 13.9 mm" % PCY, OLED_ZB),
        ("OLED Header Pins", "-6.4 mm", "%s + 13.9 mm - 2.8 mm" % PCY, "%s - 1.6 mm - oled_pin_len" % OLED_ZB,
         "6.4 mm", "%s + 13.9 mm - 0.3 mm" % PCY, "%s - 1.6 mm" % OLED_ZB),
        ("Button Nut", "button_x - button_nut / 2", "%s - button_nut_t" % YCAP, neg("button_nut / 2"), "button_x + button_nut / 2", YCAP, "button_nut / 2"),
        ("Button Body and Lugs", "button_x - button_body_d / 2", "%s - button_body_len - button_lugs" % YTOP, neg("button_body_d / 2"),
         "button_x + button_body_d / 2", "%s - button_nut_t" % YCAP, "button_body_d / 2"),
    ]
    vx0, vx1 = (("light_x + veml_hole_x - 14.2 mm", "light_x + veml_hole_x + 2.1 mm") if ev("light_x") < 0
                else ("light_x - veml_hole_x - 2.1 mm", "light_x - veml_hole_x + 14.2 mm"))
    items.append(("VEML7700", vx0, "%s - veml_post_h - 1.6 mm" % YCAP, "-7.4 mm", vx1, "%s - veml_post_h" % YCAP, "9.2 mm"))
    for it in items:
        ref_box(ref, *it)
