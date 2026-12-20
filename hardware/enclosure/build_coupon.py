"""ESPlants hub enclosure: tolerance coupon.

A 120 x 31 mm strip that prints flat (Z up, no supports) in about half an hour
and tests every size the enclosure depends on, in the direction it prints in the
real parts. Each hole has its current value from build_enclosure.py and a
variant, with its size engraved beside it.

Vertical holes (as in the header board posts, cap block, saucer
and cap posts), 8 mm tall posts, holes 7 mm deep:
    M3 heat-set insert, 7 mm posts (the pot's header board posts, the thinnest)   3.8 / 4.0 (model) / 4.2
    M2 machine screw into the plastic, 5 mm posts   1.6 (model) / 1.8
  through the plate
    M2 clearance 2.4 (model), M3 clearance 3.4 (model)
    button 11.6 (model) / 11.8
Horizontal holes into the back of the wall, clear of the posts (as in the pot's and saucer's insert bosses and the
OLED pilots, which print sideways because the pot prints upright):
    M3 heat-set insert 3.8 / 4.0 (model) / 4.2, 6 mm deep
    M2 machine screw (OLED) 1.6 (model) / 1.8, 3 mm deep

Run inside Fusion like build_enclosure.py; it opens a new design.
"""
import adsk.core, adsk.fusion

MM = 0.1  # Fusion's API works in cm
NEW = adsk.fusion.FeatureOperations.NewBodyFeatureOperation
CUT = adsk.fusion.FeatureOperations.CutFeatureOperation
JOIN = adsk.fusion.FeatureOperations.JoinFeatureOperation

PLATE = (120.0, 31.0, 3.0)          # x, y, thickness
WALL_Y0, WALL_Z = 22.0, 13.0        # wall along the back: y 22..31, 13 tall
HOLE_Z = 8.0                        # horizontal hole centers above the bed
POST_H, PILOT = 8.0, 7.0
LABEL_H, LABEL_DEPTH = 3.5, 0.6

POSTS = [(8, 7, 3.8), (20, 7, 4.0), (32, 7, 4.2), (44, 5, 1.6), (56, 5, 1.8)]   # x, post diameter, hole diameter
THROUGH = [(68, 2.4), (80, 3.4), (95, 11.6), (110, 11.8)]                    # x, diameter
WALL_HOLES = [(10, 3.8, 6), (24, 4.0, 6), (38, 4.2, 6), (52, 1.6, 3), (64, 1.8, 3)]   # x, diameter, depth
POST_Y, LABEL_Y_FRONT, LABEL_Y_WALL = 10.0, 1.2, 24.5


def P(x, y, z=0.0):
    return adsk.core.Point3D.create(x * MM, y * MM, z * MM)


def plane_z(comp, z, name):
    pi = comp.constructionPlanes.createInput()
    pi.setByOffset(comp.xYConstructionPlane, adsk.core.ValueInput.createByReal(z * MM))
    pl = comp.constructionPlanes.add(pi)
    pl.name = name
    pl.isLightBulbOn = False
    return pl


def plane_y(comp, y, name):
    pi = comp.constructionPlanes.createInput()
    pi.setByOffset(comp.xZConstructionPlane, adsk.core.ValueInput.createByReal(y * MM))
    pl = comp.constructionPlanes.add(pi)
    pl.name = name
    pl.isLightBulbOn = False
    return pl


def extrude(comp, profs, dist_mm, op, name, body=None):
    ex = comp.features.extrudeFeatures
    coll = adsk.core.ObjectCollection.create()
    for p in profs:
        coll.add(p)
    inp = ex.createInput(coll, op)
    inp.setDistanceExtent(False, adsk.core.ValueInput.createByReal(dist_mm * MM))
    if body:
        inp.participantBodies = [body]
    f = ex.add(inp)
    f.name = name
    return f


def circles(comp, plane, pts, name):
    """pts: model-space (x, y, z, d) in mm; returns the sketch."""
    sk = comp.sketches.add(plane)
    sk.name = name
    for x, y, z, d in pts:
        sk.sketchCurves.sketchCircles.addByCenterRadius(sk.modelToSketchSpace(P(x, y, z)), d / 2 * MM)
    return sk


def label(comp, plane, z, x, y, text, body, name):
    sk = comp.sketches.add(plane)
    sk.name = name
    st = sk.sketchTexts
    ti = st.createInput2(text, LABEL_H * MM)
    ti.setAsMultiLine(sk.modelToSketchSpace(P(x - 6, y, z)), sk.modelToSketchSpace(P(x + 6, y + LABEL_H + 0.6, z)),
                      adsk.core.HorizontalAlignments.CenterHorizontalAlignment,
                      adsk.core.VerticalAlignments.MiddleVerticalAlignment, 0)
    t = st.add(ti)
    ex = comp.features.extrudeFeatures
    inp = ex.createInput(t, CUT)
    inp.setDistanceExtent(False, adsk.core.ValueInput.createByReal(-LABEL_DEPTH * MM))
    inp.participantBodies = [body]
    ex.add(inp).name = name


def fmt(d):
    return ("%.1f" % d).rstrip("0").rstrip(".") if d >= 10 else "%.1f" % d


def run(_context: str):
    app = adsk.core.Application.get()
    app.documents.add(adsk.core.DocumentTypes.FusionDesignDocumentType)
    design = adsk.fusion.Design.cast(app.activeProduct)
    design.designType = adsk.fusion.DesignTypes.ParametricDesignType
    design.fusionUnitsManager.distanceDisplayUnits = adsk.fusion.DistanceUnits.MillimeterDistanceUnits
    root = design.rootComponent
    occ = root.occurrences.addNewComponent(adsk.core.Matrix3D.create())
    comp = occ.component
    comp.name = "Tolerance Coupon"
    xy = comp.xYConstructionPlane

    # plate and back wall
    sk = comp.sketches.add(xy)
    sk.name = "Plate"
    sk.sketchCurves.sketchLines.addTwoPointRectangle(P(0, 0), P(PLATE[0], PLATE[1]))
    body = extrude(comp, [sk.profiles.item(0)], PLATE[2], NEW, "Plate").bodies.item(0)
    body.name = "Tolerance Coupon"
    sk = comp.sketches.add(xy)
    sk.name = "Wall"
    sk.sketchCurves.sketchLines.addTwoPointRectangle(P(0, WALL_Y0), P(PLATE[0], PLATE[1]))
    extrude(comp, [sk.profiles.item(0)], WALL_Z, JOIN, "Wall", body)

    # posts with vertical pilots
    top = plane_z(comp, PLATE[2], "Plate Top")
    sk = circles(comp, top, [(x, POST_Y, PLATE[2], pd) for x, pd, _ in POSTS], "Posts")
    extrude(comp, [sk.profiles.item(i) for i in range(sk.profiles.count)], POST_H, JOIN, "Posts", body)
    ptop = plane_z(comp, PLATE[2] + POST_H, "Post Tops")
    sk = circles(comp, ptop, [(x, POST_Y, PLATE[2] + POST_H, d) for x, _, d in POSTS], "Post Pilots")
    extrude(comp, [sk.profiles.item(i) for i in range(sk.profiles.count)], -PILOT, CUT, "Post Pilots", body)

    # through holes in the plate
    sk = circles(comp, xy, [(x, POST_Y, 0, d) for x, d in THROUGH], "Through Holes")
    extrude(comp, [sk.profiles.item(i) for i in range(sk.profiles.count)], PLATE[2] + 1, CUT, "Through Holes", body)

    # horizontal holes into the wall's back face, where the posts don't block the iron or the key
    wb = plane_y(comp, PLATE[1], "Wall Back")
    for x, d, depth in WALL_HOLES:
        sk = circles(comp, wb, [(x, PLATE[1], HOLE_Z, d)], "Wall Hole %s" % fmt(d))
        extrude(comp, [sk.profiles.item(0)], -depth, CUT, "Wall Hole %s" % fmt(d), body)
        inside = adsk.fusion.PointContainment.PointInsidePointContainment
        assert body.pointContainment(P(x, PLATE[1] - depth + 0.2, HOLE_Z)) != inside, "wall hole %s is too shallow" % fmt(d)
        assert body.pointContainment(P(x, PLATE[1] - depth - 0.2, HOLE_Z)) == inside, "wall hole %s is too deep" % fmt(d)

    # engraved sizes on the plate's top face, and on top of the wall for its holes
    wtop = plane_z(comp, WALL_Z, "Wall Top")
    for x, d in [(x, d) for x, _, d in POSTS] + THROUGH:
        label(comp, top, PLATE[2], x, LABEL_Y_FRONT, fmt(d), body, "Label %s at %d" % (fmt(d), x))
    for x, d, _ in WALL_HOLES:
        label(comp, wtop, WALL_Z, x, LABEL_Y_WALL, fmt(d), body, "Label %s at %d" % (fmt(d), x))

    bb = body.boundingBox
    print("coupon mm", [round(q / MM, 2) for q in (bb.minPoint.x, bb.minPoint.y, bb.minPoint.z, bb.maxPoint.x, bb.maxPoint.y, bb.maxPoint.z)],
          "lumps", body.lumps.count)
    bad = [design.timeline.item(i).name for i in range(design.timeline.count)
           if design.timeline.item(i).healthState != adsk.fusion.FeatureHealthStates.HealthyFeatureHealthState]
    print("timeline items", design.timeline.count, "unhealthy", bad)
    app.activeViewport.fit()
