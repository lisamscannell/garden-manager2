# Hub Enclosure: Design Brief

The brief for modeling the ESPlants hub's case in Fusion, with the
`fusion-modeling` skill from `Code/fusion-modeling-agent`. Dimensions marked
*est.* come from typical part datasheets and must be measured on the real parts
before the interfaces are frozen.

## What it has to do

- Hold the ESP32 DevKit, the 16-channel mux, a header board for 16 probes, the
  0.96" OLED, the wake button and the two air sensors.
- Work **on a shelf or on a wall**, with the same printed shell.
- Let probes plug in and out, so a plant can move channels. The ordered parts
  are 3-pin servo extension leads (2.54 mm female plug), so the hub side is
  2.54 mm male header pins. Servo plugs don't latch, so a cable clamp below
  them takes any tug.
- Keep the temp/RH sensor out of the ESP32's warm air (the louvered saucer,
  walled off from the electronics bay by the pot floor).
- Give the light sensor a clear view up.
- FDM print in PLA or PETG on a 0.4 mm nozzle, without supports where possible.

## Layout: half pot on a louvered saucer (chosen 2026-12-15)

A terracotta-style flowerpot cut in half through its axis, standing in a
saucer whose wall is a stack of sloped louver blades, like a weather-station
screen. Five printed parts; pot, saucer and soil cap screw to the back plate:

| Part | Prints | Holds |
|---|---|---|
| Pot | upright, no supports (cone flares 6 deg; the rim collar is 45 deg) | Main board with the ESP32, header board with the mux, OLED behind a window just under the rim |
| Saucer | upright, **needs supports** under the louver blades (about 45 deg; they failed without) | SHT31 in moving air, below the ESP32 so its heat rises away |
| Soil cap | top face down | VEML7700 under the light window, wake button |
| Cable clamp | flat | Pinches the probe cables in the channel |
| Back plate | flat | Two keyholes for the wall; spine the others screw to |

- The pot floor separates the electronics bay from the saucer, so the SHT31
  sees room air, not ESP32 air.
- Probe plugs and the USB lead go down through a walled channel at the back of
  the saucer, so every cable exits the bottom: wall or shelf.
- On a shelf it stands on the saucer; there is no separate stand.
- The ESP32 antenna end points up into the rim, away from the probe wiring.

The model is built by `hardware/enclosure/build_enclosure.py`, run through
Fusion's MCP server (`fusion_mcp_execute`, `featureType: script`). Every size
in it is a named user parameter, so the shape is changed in Fusion's Change
Parameters dialog, not by editing the script.

## Probe header board (decided 2026-12-15)

Only straight parts were bought: male headers on the hub, plain female servo
plugs on the cables. So the headers live on a separate small protoboard lying
flat just above the pot floor, long pins pointing down. The plugs push up onto
them through the floor slot, and the cables hang straight down the saucer's
cable channel with no bends inside the pot.

- **Header board:** 58 x 21 mm, cut from a 30 x 70 board (which doesn't fit
  whole: its corners reach 46 mm out, the pot's inside radius there is 37).
  Cut so 22 x 8 holes are left, centered; the 8th row, in front of the mux,
  takes the wires to the main board. Underside 30 mm above the saucer's foot (8 mm over
  the pot floor), on four 7 mm posts with M3 heat-set inserts and M3 x 8 screws.
- **Headers:** RC-receiver style, a 3 x 16 block (41 x 7.6 mm): each channel a
  column of signal, 3V3, GND; the 3V3 and GND rows are bus lines.
- **Mux on the header board**, on its female sockets on the top side, its
  C0-C15 row two rows behind the signal row (2026-12-19). The empty row between
  is a pass-through: each probe's wire is soldered to its header pin on top,
  goes down that hole and reaches the mux socket pin underneath. The 16 probe signals never leave this board;
  7 wires go straight up in front of the mux to the main board (SIG, S0 to S3, 3V3, GND; EN tied to GND
  here). The Plant Hub Build Sheet was updated to match (2026-12-16).
- **Main board** now carries the ESP32, the two capacitors and the I2C
  junction: a 50 x 70 mm board (18 x 24 holes), used uncut on its own 2 mm
  corner holes (2026-12-19; it was a 60 x 70 cut). Bottom edge 46.7 mm up, on
  14 mm standoffs so the ESP32 sits forward and its USB plug drops in front of
  the header board. The ESP32's pin rows are 9 holes (22.9 mm) apart, so it sits
  centered on the 18 columns and over the USB passage. The standoffs are 5 mm across; 8 mm ones would
  reach the keyhole pockets.
- **Soldering layouts**, hole by hole: `hardware/perfboard/header_board.svg` and
  `main_board.svg`, drawn by `build_perfboards.py` there.
- **USB cable:** a 13 mm wide passage reaches forward from the cable channel
  (through the pot floor and the saucer) under the USB plug; the cable joins
  the probe cables in the channel.
- **Exit:** cables leave through the bottom of the channel on a wall, or out
  a 46 x 6 mm notch in the back plate when it stands on a shelf.
- The SHT31 sits left of the USB passage (x -17), turned so its header pins
  face the passage. Its four female plugs come up through a 4 x 12 mm slot in
  the pot floor, in front of the header board (see "SHT31 mount" below).

Reference boxes for every board, plug and sensor are in the model as a
separate component, "Electronics (reference)" (not printed). With them, Fusion
finds no overlaps. Tightest gaps: SHT31 plugs to their slot 0.7 mm, probe
plugs to the slot and channel walls 2.0 mm, mux to header-board posts 3.3 mm, USB plug to the header board 2.2 mm,
main board to the mux 2.6 mm.

## SHT31 mount (reworked 2026-12-23, pass 15)

On the first print the header pins touched the underside of the pot floor, and
the wire hole was on the other side of the board from the pins. The model had
no stand-in for the pins or plugs, so the overlap check missed it. Now:

- the board is turned 180 deg (`sht_x` -17, `sht_z` 26.5), which puts the pins
  5.1 mm right of its center (`sht_pin_x`). Where they were, plugs would hit a
  header board post and the pot wall;
- the post is 5 mm tall, was 8 (`sht_post_h`). Pins 8.5 mm above the board
  now end 2.9 mm below the pot floor, including the two spare pins;
- the rest pin moved out from under the header's solder joints;
- the round wire hole is now a 4 x 12 mm slot (`sht_slot_w`, `sht_slot_l`)
  right over the pins. The plugs (assumed 14 mm long) pass through it.

"SHT31 Plugs" and "SHT31 Spare Pins" are now in "Electronics (reference)".
Checked in Fusion: no overlaps; plugs to the slot 0.7 mm, to the header board
4.9 mm. Not yet printed.

A pot printed before this can be kept: file its 5 mm round hole straight back
by 7 mm, into a slot 12 mm long. The saucer has to be reprinted.

## Probe cable clamp (2026-12-16)

The servo plugs don't latch, so tugs on the cables are stopped below them:

- The 16 flat cables hang in one row down the cable channel (now 15.5 mm deep;
  the row sits 9.7 mm from the back, `probe_z`, in line with the probe pins).
- A 40 mm rib on the inside of the back plate sits behind the row, 7 to
  12.5 mm above the foot.
- A separate printed bar (49.4 x 5.5 x 3.0 mm) with a 1 mm foam or felt strip on
  its back face sits in front of the row. Its screw holes sit just outside the
  cable row; the first print, 45.4 mm long, left only 0.3 mm of plastic
  between each hole and the bar's end and broke there. The saucer's cable
  channel (`chan_w`, 50 mm) is now 4 mm wider than the pot's floor slot
  (`cable_w`, 46 mm) so the bar runs 2.3 mm past each hole; the saucer's insert
  blocks and the back plate's matching screw holes moved 2 mm outward with it.
- Two M2 x 16 button head screws, driven from outside the back plate just
  beside the cable row into 1.8 mm holes in the bar (they cut their own
  thread), pull the bar back and pinch the cables. Their counterbores are
  2.8 mm deep so the screws get 2.6 mm into the bar.
- The shelf exit notch in the back plate is now 6 mm tall, below the clamp.
- Changing a probe: loosen the two screws from behind, swap it from below,
  tighten.

Checked in Fusion: cables touch the rib and sit 1 mm (the foam) from the bar,
the bar clears the channel walls by 0.3 mm and the plugs by 1 mm, and nothing
solid lies on either screw path.

## Soil cap screw (2026-12-16)

One M3 x 8 button head screw holds the soil cap: down through a
counterbored hole on the center line, 4 mm from the back, into an 8 x 8 x
10 mm block on the back plate's inner face, into an M3 heat-set insert (4.2 mm
hole). A square block rather than a round
boss so it prints cleanly with the back plate lying flat. The light window and
button sit either side of it; the block is 11.5 mm from the VEML7700 board and
12.9 mm from the button nut. The cap comes off with this one screw; the back
plate's screws stay put.

## Interfaces (measure before freezing)

| Part (as ordered) | Size (mm) | Notes |
|---|---|---|
| ESP32 DevKit, 38-pin (already owned) | 55 x 26 *est.* | Pin rows 9 holes (22.9 mm) apart (2026-12-20). Length varies, 51.5 to 55. USB end at the bottom |
| DORHEA CD74HC4067 breakout | 40.6 x 17.8 (confirmed) | On the header board |
| Probe header block, 3 x 16 male pins | 41 x 7.6, pins 8.5 tall | Under the header board, through the pot floor slot |
| YXQ servo extension plug (female) | about 8 x 2.5 x 14 *est.* | No latch: the cable clamp takes tugs |
| ELEGOO 0.96" SSD1306 (white) | 27.3 x 27.8 (confirmed) | See the OLED section |
| BTFO VEML7700 breakout | about 16.3 x 16.6 (photo) | Under the light window |
| Teyleten SHT31-D breakout | about 12.5 x 11.2 (photo) | In the louvered saucer |
| Main protoboard | 50 x 70, 18 x 24 holes | Uncut; 2 mm mounting holes 2 mm in from the corners |
| Header protoboard | 30 x 70 | Cut to 58 x 21 (22 x 8 holes) |
| Wake button | panel mount, 11.7 mm thread | Owned; 12.2 mm hole in the soil cap |
| 100 uF electrolytic | 6.3 dia x 11 *est.* | Lies flat on the board |

## Breakout boards, from a photo (2026-12-15; hole spacings rounded to 35 and 11 mm)

Scaled from a top-down photo using the mux (40.6 x 17.8, confirmed) and the
2.54 mm pin pitch; expect about +/-0.3 mm. Positions are hole or chip centers,
measured from the board edges with the pins as shown in the photo.

| Board | Outline | Holes | Sensor / notes |
|---|---|---|---|
| CD74HC4067 mux (blue, "V599") | 40.6 x 17.8 | Two, about 3 mm, on the 8-pin (right) side: 2.5 from the right edge, 2.5 from top and bottom, 35 apart | C0 to C15 down the left edge; SIG, S3 to S0, EN, VCC, GND on the right |
| SHT31-D (purple) | about 12.5 x 11.2 | One, about 2.2 mm (M2): 3.0 from the right edge, 2.9 from the top | Pins VIN, GND, SCL, SDA down the left edge; sensor about 7.6 from the left, 8.0 from the top; two extra pads lower right |
| VEML7700 (blue, Adafruit-style) | about 16.3 x 16.6 | Two, about 2.5 mm, on the left edge: 2.1 from the left, 2.2 from top and bottom, 11 apart | Pins SDA, SCL, GND, 3Vo, VIN down the right edge; sensor window about 7.7 from the left (8.7 in the photo, corrected after the first print), 7.4 from the top |

## OLED

Board confirmed: 27.3 x 27.8, four M2 holes (about 2.0 mm) 2 mm in from each
edge, 23.3 x 23.8 apart. Glass: the standard 0.96 in panel (26.7 x 19.26,
height not measured), its top 4 mm below the board's top (pin) edge
(measured), so its center is 0.27 mm above the board's. The lit area sits 2 mm
above the glass center (found with the test frame below).

Mounting (2026-12-17, layout from the OLED test frame): the OLED sits behind a
bevelled window in the pot body, just under the collar (a 27.8 mm board does
not fit in the 22 mm rim under the soil cap). The first version's closed glass
pocket did not fit the real display: the ribbon cable and the header pins sit
just above and below the glass. Now a flat pad inside the wall carries:
- a plus-shaped relief 1.8 mm deep (`oled_relief`, the board's front face to
  the glass's front face): a band across the full board width for the glass,
  plus a 14 mm slot (`oled_slot_w`) up and down through the pad's edges for
  the ribbon (bottom) and the pins (top), the pin slot 0.5 mm deeper
  (`oled_pin_slot_extra`);
- four corner seats with 1.8 mm M2 holes, 3 mm deep, at the board's holes:
  M2 x 4 button head screws through the board cut their own thread (an M2
  insert can't fit: it would leave about 0.1 mm beside the glass band). Skin left in front of the pilots:
  1.9 mm (lower pair), 1.6 mm (upper);
- the window: viewing area + 0.4 mm per side, bevelled 45 deg outward.

The pad now runs up through the rim collar and is as wide as the bevel gets
(48.5 mm). With the window 2 mm higher, the bevel broke through the collar's
thin shell (it had left only about 0.7 mm there before); now it cuts into solid
everywhere. Checked in Fusion: a 26.7 x 19.26 glass block and the board fit
without touching the pot, the board seats on 92 mm2 of pad, a 1 mm ray grid
over x +/-26, y 80 to 125 finds no opening outside the window, and no printed
parts interfere.

Lowered 5 mm (2026-12-17): `oled_y` 100 to 95 mm. The header pins with wire
connectors on them now clear the ESP32's top end by only 0.8 mm (5.8 mm at
100); every mm lower takes 1 mm off that. The ESP32's length is an estimate
(55 mm; these boards run 51.5 to 55), so measure it before printing the pot.

### OLED test frame (2026-12-17)

`hardware/enclosure/build_oled_frame.py` builds a 31.9 x 32.4 mm frame (5.1 mm deep in its first version)
that holds only the display, so the mount can be printed and adjusted in a few
minutes. Print file: `print/esplants_hub_oled_frame.3mf`, front face down, no
supports. The layout follows a 1.3 in frame found online
(`Ssd1306 1.3 Frame.stl`), resized to this board and its confirmed hole
layout:

- 1 mm front plate with the window (viewing area + 0.4 mm per side);
- behind it, one 1.5 mm deep recess shaped like a plus sign: a band the full
  width of the board pocket for the glass (glass height + 0.5 mm per side),
  and a 14 mm slot from that band to the top and bottom edges for the ribbon
  and the pins;
- measured on the real display (2026-12-17): the top of the glass is 4 mm
  below the board's top (pin) edge (`glass_top_gap`). With the standard
  19.26 mm glass, its center sits 0.27 mm above the board center, so the glass
  band and window are shifted up by that much (`glass_dy` is derived from the
  gap). If the glass is the standard height, the gap below it is 4.54 mm;
  measuring that would confirm `glass_h`;
- first test print (2026-12-17): the glass and board fit; the window was
  moved up 2 mm to line up with the lit area (`va_dy` = 2 mm: the viewing area
  sits 2 mm above the glass center, the usual offset away from the ribbon end);
- second variant (2026-12-17): side walls cut down to the pads
  (`OPEN_SIDES` in the script, the "Open Sides (test)" feature in Fusion), so
  you can see from the side whether the board rests on its pads. The print is
  now 2.5 mm thick; suppress that feature to get the walls back;
- third variant (2026-12-17): pads 1 mm taller (`relief_depth` 1.5 to 2.5 mm),
  which also deepens the glass band and slots, since all three are one cut.
  With open sides the print is 3.5 mm thick; 3.5 mm in front of the board also
  gives an M2 x 4 screw 1.1 mm of spare depth;
- fourth variant (2026-12-17): at 2.5 mm the glass sat back from the plate,
  so `relief_depth` is 2 mm (a little under the glass stack, so the glass
  touches the plate and the screws close a small gap at the pads). The pin
  slot (top) is cut 0.5 mm further into the plate (`pin_slot_extra`), leaving
  0.5 mm of plate there. 3.0 mm thick with open sides;
- fifth variant (2026-12-17): `relief_depth` 1.8 mm, 2.8 mm thick with open
  sides;
- **settled (2026-12-17): `relief_depth` 1.8 mm fits; walls back on
  (`OPEN_SIDES = False`). The print is 31.9 x 32.4 x 5.4 mm.** Settled values:
  `glass_top_gap` 4, `va_dy` 2, `relief_depth` 1.8, `pin_slot_extra` 0.5,
  `slot_w` 14, `glass_slack` 0.5 (all mm);
- the four corners left standing (7.0 x 3.8 mm at the top, 7.0 x 4.35 mm at
  the bottom) are the pads the board rests
  on, with 1.6 mm M2 pilots through them at the board's holes. The pads and
  plate were 2.5 mm thick together in the first version, so an M2 x 4 screw
  (2.4 mm past the board) just fit without poking out the front;
- the reference's clip lips are left out: the screws hold the board.

Every size is a user parameter (Modify > Change Parameters): `relief_depth`
(how far the glass, ribbon and pins can stand proud of the board), `slot_w`,
`glass_slack`, `glass_top_gap`, `glass_h` and `va_dy` (where the glass and viewing area sit),
`win_margin`, `pcb_clear`.
The same layout is now in the pot (see Mounting above).

## Button

A panel-mount momentary push button (11.7 mm thread, threaded body 16.5 mm
deep, both measured) through a 12.2 mm hole in the soil cap. It sits 25 mm
right of center and 25 mm from the back, not on the center line: there, its
solder lugs and wires would land on the OLED's board and header pins, which
sit right below the front of the cap (the threaded body alone cleared the OLED
board by only 4.6 mm). A flexure button in the cap was modeled first and
dropped for this.

Stand-ins for the nut (16 mm across, typical), the threaded body and 6 mm of
solder lugs and wire bends (assumed) are in "Electronics (reference)". At the
new position nothing collides; closest gaps: lugs to the main board 3.8 mm,
body to the back plate 5.5 mm, lugs to the OLED board 9 mm, nut to the
VEML7700 board 9.4 mm.

The light window mirrors the button: 25 mm left of center, 25 mm from the
back (`light_x` and `light_z` are tied to the button's parameters, so moving
the button moves both). The VEML7700 board is turned so its screw-hole edge
faces the center line; its closest gap is 1.45 mm to the rim wall, 11.8 mm to
the back plate. On the first print the sensor sat about 1 mm (by eye) from the
window's center, toward the screw holes, so the board's posts moved 1 mm away from the center
line (`veml_hole_x` 6.6 to 5.6, 2026-12-24). The top of the cap now reads: one screw at the back center,
light window on the left, button on the right.

## Driving parameters

The full list with comments is at the top of `build_enclosure.py` (`PARAMS`).
The ones that set the overall shape:

| Name | Value | Why |
|---|---|---|
| `wall` | 2.0 | Five perimeters at 0.4 mm |
| `r_bot`, `r_top` | 38, 48 | Pot radius at floor and under the rim |
| `body_h` | 96 | Pot body height |
| `rim_h`, `rim_out` | 22, 4 | Rim band and how far it stands proud |
| `saucer_h`, `saucer_r` | 20, 46 | Sensor pod |
| `blade_n`, `blade_depth`, `blade_drop` | 3, 4, 4 | Louver count, depth and slope (45 deg) |
| `cable_w`, `cable_d` | 46, 15.5 | Cable channel at the back of the saucer |

Overall: 104 wide, 138 tall, 52 deep plus the 4 mm back plate.

## References (Autodesk Gallery assembly catalog, starter shortlist)

Searched the starter shortlist in `fusion-modeling-agent/catalog/` only (it
covers reviewed picks from batches 00 to 10, not the full dataset). Personal,
non-commercial use, which the dataset terms allow.

| Batch | Assembly | What to study |
|---|---|---|
| 10 | `146064_10008f08` | Small PCB module: base, lid, Micro-USB opening, threaded insert |
| 10 | `141283_c0a94fab` | Vented case with separate base and lid (vent slots for the pod) |
| 05 | `66580_8e306edc` | Two-piece enclosure with a USB opening |

## Hardware (from the kits on hand, 2026-12-17)

Everything comes from two kits already owned: Kadrick heat-set inserts (M2 to
M5) and Fgruh hex socket button head screws (M2 to M5, with nuts and washers).
Full sizes and counts: `fusion-modeling-agent/local-data/Hardware_Inventory.md`.
There are no self-tapping screws and nothing in M2.5, so every M3 screw goes
into a heat-set insert and every M2 screw cuts its own thread in a 1.8 mm
printed hole (fine for small boards that rarely come off).

| Qty | Part | Where |
|---|---|---|
| 11 | M3 x 5 heat-set inserts (4.5 mm top, 3.9 mm bottom; 4.2 mm holes) | Pot bosses (4), saucer bosses (2), header board posts (4), cap screw block (1) |
| 11 | M3 x 8 button head screws | Back plate into the pot and saucer (6; heads in 1.8 mm counterbores), header board (4), soil cap (1) |
| 7 | M2 x 4 button head screws | OLED (4, 3 mm holes), SHT31 (1), VEML7700 (2; its 2.5 mm holes take M2) |
| 4 | M2 x 8 button head screws | Main board, into 1.8 mm holes in its standoffs |
| 2 | M2 x 16 button head screws | Probe cable clamp, from outside the back plate (2.4 mm holes, 4.5 mm counterbores) |
| 2 | Wall screws (head under 8 mm, shank under 4 mm, e.g. #6 pan head) and anchors | Keyholes, wall mounting only |
| - | Thin foam or felt strip, about 45 x 5 mm, 1.5 mm thick | Probe cable clamp |
| - | Hot glue | Seal around the SHT31 wires in the pot floor slot |
| - | Soldering iron tip or insert tool | Setting the heat-set inserts |
| - | 3.2 mm (1/8 in) drill bit | Mounting holes in the header board (its own holes are about 1 mm): enlarge the grid holes at columns 1 and 22, rows 2 and 7, before cutting the short ends off (only 0.7 mm of board is left beside each one). The main board needs no drilling |

The button comes with its own nut. Stack-ups: an M3 x 8 through a 1.6 mm board
leaves 6.4 mm of thread for a 5 mm insert in a deeper hole (8 to 9 mm); through
the back plate (2.2 mm under the counterbore) it leaves 5.8 mm in the bosses'
6 mm holes. The header posts are 7 mm across: 1.4 mm of wall around
each 4.2 mm insert hole, and just clear of the floor slot's edge (8 mm hung over
it by 0.3 mm).

## Status (2026-12-16): ready for test prints

**Model.** `hardware/enclosure/build_enclosure.py` builds the whole design in a
new Fusion document. It was rewritten so the model follows its parameters
(Modify > Change Parameters): every sketch point is dimensioned from the sketch
origin by an expression, and all 185 timeline features are healthy with every
sketch fully constrained. Two limits, both noted in the script:
- position dimensions keep their side of the center line or back plane, so a
  parameter can't move a feature across it;
- the VEML7700 board is turned for the side the light window is on when the
  script runs; rerun it if the window moves to the other side.

Parameter flex test, run in Fusion after the rewrite (each case applied, checked,
restored): r_top 54 / body_h 86; r_bot 36 / rim_h 26 / blade_n 4 / post_n 7;
wall 2.4 / saucer_h 24 / cable_d 15; button 20, 28 / oled_y 95 / keyhole_pitch
36. Every case recomputes with no errors, each printed part stays one solid,
and the back plate follows the pot's outline. The only collisions reported are
real ones: the 58 mm header board no longer fits when the pot is narrowed
(r_bot 36) or the wall thickened (2.4 mm).

**Printability fixes** (meant to avoid supports in the orientations below. The
saucer failed that test: its louvers came out bad without supports on 2026-12-23,
PLA. The other parts haven't been printed yet, so don't assume they're fine
without; keep the slicer preset's supports): the four insert bosses are filled out to the wall (no pockets where
the round boss met the sloped wall), the rim pair with a 45 deg underside; the OLED pad's underside
sloped 45 deg; the OLED window bevel raised from 30 to 45 deg so its top face
doesn't sag; louver blades now 4 mm deep with a 4 mm drop (45 deg, was 7 deep
with a 4 drop, about 30 deg).

**Print files** in `hardware/enclosure/print/` (3MF, millimeters), already
turned onto their print faces by `hardware/enclosure/orient_3mf.py`:

| File | Prints | Size (mm) |
|---|---|---|
| `esplants_hub_pot.3mf` | upright on its floor | 104 x 52 x 118 tall |
| `esplants_hub_saucer.3mf` | upright on its floor, with supports | 92 x 46 x 20 |
| `esplants_hub_soil_cap.3mf` | top face down | 99.4 x 49.7 x 5 |
| `esplants_hub_back_plate.3mf` | outer face down | 104 x 138 x 18 |
| `esplants_hub_cable_clamp.3mf` | on its back face | 49.4 x 5.5 x 3.0 |
| `esplants_hub_oled_frame.3mf` | front face down (OLED test frame, not part of the enclosure) | 31.9 x 32.4 x 5.4 |

To re-export after a change: run the build script in Fusion, export each
printed component as 3MF into `print/`, then run `orient_3mf.py`.

**Saved.** Fusion: "ESPlants Hub Enclosure" in Admin Project. Archive copy:
`hardware/enclosure/esplants_hub_enclosure.f3d`. The archive copy,
`build_enclosure.py` and the 3MF files are current (pass 15); the Fusion cloud
copy predates it.

History: pass 1 (shapes), pass 2 (structure), pass 3 (OLED, sensors, button),
pass 4 (header board, USB passage), pass 5 (cable clamp), pass 6 (cap screw),
pass 7 (button stand-ins), pass 8 (OLED mount from the test frame), pass 9
(boss fills, inserts instead of self-tapping screws, OLED 5 mm lower), pass 10
(back plate outline follows the pot's rim collar exactly, where it stuck out
up to 0.4 mm before; louver posts turned square to the rim, they were 6 deg
off), pass 11 (main board changed to an uncut 50 x 70 on M2 screws; only the
back plate changed), pass 12 (probe pins one row forward for the pass-through
row; pot, saucer, back plate and clamp changed, header posts moved onto
the board's hole grid, clear of the mux), pass 13 (main board centered for the
narrower ESP32; only the back plate changed), pass 14 (tested hole sizes: inserts 4.2, M2 1.8,
button 12.2; all five parts changed), pass 15 (SHT31 turned and lowered, plug slot; pot and
saucer changed; VEML7700 posts moved 1 mm, soil cap changed). Screenshots of each
pass were removed on 2026-12-23; they are in the git history.

## Tolerance coupon (2026-12-16, updated 2026-12-17 for inserts, 2026-12-19 for the 7 mm header posts)

`hardware/enclosure/print/esplants_hub_tolerance_coupon.3mf` (built by
`hardware/enclosure/build_coupon.py`): a 120 x 31 mm strip, 13 mm tall at its
back wall, printed flat with no supports. Print it in the same material and
settings as the enclosure. Every hole is engraved with its size.

**Results (2026-12-23):** 4.2 is best for the M3 inserts and 1.8 for the M2
screws (both were 0.2 smaller in the model; now set in `build_enclosure.py`).
The 2.4 and 3.4 clearance holes work as they are. The button is too tight in
11.6, 11.8, 11.9 and 12.0; 12.2 is best, from a second test print
(`print/esplants_hub_button_test.3mf`, made by `build_button_test.py`, with 12.2
and 12.4), and is now set too. All three are in the pass 14 print
files.

| Test | Holes | Prints like | Try | If the other size works better, set |
|---|---|---|---|---|
| M3 heat-set insert, vertical | 3.8 / 4.0 / 4.2, 7 mm posts | header posts, cap block | Insert goes in straight and flush, the post doesn't split | `insert_hole_d` |
| M2 machine screw | 1.6 / 1.8, 5 mm posts | main board standoffs, SHT31 post, VEML posts, clamp bar | An M2 x 4 screw cuts its thread, holds firm | `m2_pilot_d` |
| M2 clearance | 2.4, through | clamp screw holes | An M2 screw slides through | `m2_clear_d` |
| M3 clearance | 3.4, through | back plate and cap holes | An M3 screw slides through | `screw_clear_d` |
| Button | 11.6 / 11.8, through | soil cap | The button threads in, nut tightens flat | `button_d` |
| M3 heat-set insert, sideways | 3.8 / 4.0 / 4.2, into the back of the wall | pot and saucer bosses | Insert goes in straight and flush, no bulge | `insert_hole_d` |
| M2 machine screw, sideways | 1.6 / 1.8, into the back of the wall | OLED holes | An M2 x 4 screw | `m2_pilot_d` (OLED shares it) |

Changing a value: edit it in `PARAMS` in `build_enclosure.py` (or Change
Parameters in the saved Fusion model), rebuild, re-export, and run
`orient_3mf.py`.

## Still open

1. The OLED glass height (19.26 mm assumed): the gap below the glass should
   be 4.54 mm if that's right.
2. The button's solder lugs plus wire below its threaded body: assumed 6 mm;
   more than about 9 mm reaches the main board's top edge.
3. The fusion-modeling skill's Validation Checklist was not run as a formal
   pass; the checks done are listed under Status.
4. The ESP32's real length: the OLED's pin connectors clear its top end by
   0.8 mm on the model's 55 mm estimate (see OLED).
