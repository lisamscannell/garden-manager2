# Hub Enclosure: Design Brief

The brief for modeling the ESPlants hub's case in Fusion, with the
`fusion-modeling` skill from `Code/fusion-modeling-agent`. Dimensions marked
*est.* come from typical part datasheets and must be measured on the real parts
before the interfaces are frozen.

## What it has to do

- Hold the ESP32 DevKit, the 16-channel mux, a header board for 16 probes, the
  0.96" OLED, the wake button and the two air sensors.
- Stand **on a table or shelf**. (The first version could also hang on a wall; see
  "Why it changed" below.)
- Let probes plug in and out, so a plant can move channels. The ordered parts
  are 3-pin servo extension leads (2.54 mm female plug), so the hub side is
  2.54 mm male header pins. Servo plugs don't latch, so a cable clamp behind
  them takes any tug.
- Keep the temp/RH sensor out of the ESP32's warm air (the louvered saucer,
  walled off from the electronics bay by the base).
- Give the light sensor a clear view up.
- FDM print in PLA or PETG on a 0.4 mm nozzle, without supports where possible.

## Layout: round pot on a louvered saucer (table-top, 2026-12-29)

**Why it changed.** The first design was a half pot with a flat back, for a wall
or a shelf. It was printed and assembled, and it did not fit once all the wires
were in. The table-top version is a full round pot with about 2.5 times the room
inside. Cables can't leave through the bottom on a table, so they go straight out
the back. The wall version is in the git history (commit `cb2413c`, pass 15).

| Part | Prints | Holds |
|---|---|---|
| Pot | upright; supports for the tops of the two back openings | Screen behind its window; the cap |
| Base | upright | Both circuit boards, and the lower half of the cable clamp |
| Saucer | upright, **needs supports** under the louver blades | SHT31 in moving air, under the base |
| Soil cap | top face down | VEML7700 under the light window, wake button |
| Cable clamp | flat, screw recesses up | Pinches the probe cables on the base |

Sizes: 120 mm across the rim, 123 mm tall; the clamp reaches 58 mm behind the
axis, inside the 60 mm rim. Both boards are used as already soldered.

- **Header board:** stands on edge at the back, mux to the front, probe pins
  pointing out the back. Its **row 8 (the wires to the main board) is at the top**.
  Seen from behind, probe **channel 0 is at the left**, 15 at the right, and on
  each plug **signal is at the bottom**, GND at the top.
- It slides behind a 2 mm lip at its bottom corners (lean its top back a little,
  over the lip) and is held by two screws in its upper holes. It rests on four
  3 mm pads that keep its solder joints off the uprights. The lower two holes are unused.
- **3V3 wiring as built (2026-12-30):** two header pins face the mux side at columns 2
  and 21, joined to the ends of the probes' 3V3 row. The ESP32 plugs onto one; a
  plug-in jumper runs from the other to the header at the mux's VCC. A notch in each
  upright (`end_pin_x`, `end_gap`) makes room for the connector and its wire.
- **Main board:** lies flat above it, USB end to the back, ESP32 antenna to the
  front. 15 mm between the two boards for the 7 harness wires. Four M2 x 3 heat-set
  inserts and M2 x 4 screws hold it. The holes are 2.8 mm (`m2_insert_d`), the best fit
  for these inserts (2026-12-29).
- **Probe slot:** 46 x 12 mm. The plugs end about flush with the pot wall.
- **USB hole:** 16 x 12 mm, right behind the ESP32's connector. The cable's whole
  plug body has to pass through it; its size is assumed (11 x 7 mm stand-in).
- **Cable clamp:** the probe cables cross a ledge on the base just behind the
  pot, and a bar with 1 mm of foam or felt under it (compressed) presses on them.
  Two screws from above. With the bar off, a plug slides out over the ledge.
- **Air sensor:** the base separates the electronics bay from the saucer. The
  SHT31's four plugs go down through a 4 x 12 mm slot in the base; seal it with
  hot glue around the wires.

The model is built by `hardware/enclosure/build_enclosure.py`, run through
Fusion's MCP server (`fusion_mcp_execute`, `featureType: script`). Every size
is a named user parameter, changed in Fusion's Change Parameters dialog.

## Assembly order

1. Set the inserts: pot (4 in the bottom blocks, 2 under the cap), base (2 in
   the uprights, 2 in the clamp ledge, and 4 small M2 ones for the main board).
2. Screw the header board, then the main board, to the base and wire them in the
   open. Lead the SHT31's wires down through the base's slot.
3. Screw the screen into the pot. Lower the pot straight down over the base, the
   screen opposite the clamp. There is at least 1 mm to spare on every side, not 2.
4. Turn it all upside down (the base rests on the pot), plug in the SHT31, and
   put the saucer on. The four M3 x 16 screws go through saucer and base into the pot.
5. Turn it upright. Plug in the screen, button and light sensor through the open
   top, then screw the cap on.
6. Plug in the probes and the USB cable from behind, then fit the clamp bar.

## Interfaces (measure before freezing)

| Part (as ordered) | Size (mm) | Notes |
|---|---|---|
| ESP32 DevKit, 38-pin (already owned) | 55 x 26 *est.* | Pin rows 9 holes (22.9 mm) apart (2026-12-20). Length varies, 51.5 to 55. USB end at the back |
| DORHEA CD74HC4067 breakout | 40.6 x 17.8 (confirmed) | On the header board |
| Probe header block, 3 x 16 male pins | 41 x 7.6, pins 8.5 tall | On the back of the header board, facing the probe slot |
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
| CD74HC4067 mux (blue, "V599") | 40.6 x 17.8 | Two, about 3 mm, on the 8-pin (right) side: 2.5 from the right edge, 2.5 from top and bottom, 35 apart | C15 to C0 down the left edge; SIG, S3 to S0, EN, VCC, GND down the right, so C0 is at the GND end (corrected 2026-12-30: it was noted the other way round) |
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

The pad runs up through the rim collar and is as wide as the bevel gets
(48.5 mm), so the bevel always cuts into solid. The table-top pot reuses this
mount unchanged, at `oled_y` 80 and `oled_face_z` 48.4 (from the pot's axis). The
display's header pins now sit in front of and above the ESP32, clear of it.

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

## Soil cap

The button (panel mount, 11.7 mm thread, body 16.5 mm deep, both measured) goes
through a 12.2 mm hole 25 mm right of center. The light window mirrors it on the
left, and two M3 screws sit at 51 mm left and right, all in one line. The stand-in
for the button's solder lugs assumes 6 mm below its body; that ends about 23 mm
above the ESP32. The VEML7700 board is turned so its screw-hole edge faces the
center; its posts include the 1 mm correction from the first print.

## Driving parameters

The full list with comments is at the top of `build_enclosure.py` (`PARAMS`).
The ones that set the overall shape:

| Name | Value | Why |
|---|---|---|
| `wall` | 2.0 | Five perimeters at 0.4 mm |
| `r_bot`, `r_top` | 48, 56 | Pot radius at the base and under the rim. The main board's corners are 43 out and must pass through the bottom |
| `body_h` | 78 | Pot body height |
| `rim_h`, `rim_out` | 22, 4 | Rim band and how far it stands proud |
| `saucer_h`, `saucer_r` | 20, 54 | Sensor pod |
| `base_r`, `base_t` | 52, 3 | Base plate; rests on the louver posts and the screw pillars |
| `hdr_z`, `board_y` | 29.5, 59.5 | Header board behind the axis; main board height |
| `usb_w`, `usb_h` | 16, 12 | USB hole: change these to suit the cable's plug |
| `slot_w`, `slot_h` | 46, 12 | Probe slot |

Two things don't follow by themselves: a wider pot needs `jaw_z0` and `jaw_z1`
moved back with it, and a fourth louver blade needs a taller saucer than 24 mm.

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
There are no self-tapping screws and nothing in M2.5. Every M3 screw and the main
board's M2 screws go into heat-set inserts; the other M2 screws cut their own thread
in a 1.8 mm printed hole (fine for small boards that rarely come off).

| Qty | Part | Where |
|---|---|---|
| 10 | M3 x 5 heat-set inserts (4.2 mm holes) | Pot bottom (4), cap blocks (2), header board uprights (2), clamp ledge (2) |
| 4 | M3 x 16 button head screws | Up through saucer and base into the pot |
| 6 | M3 x 8 button head screws | Header board (2), soil cap (2), cable clamp (2) |
| 4 | M2 x 3 heat-set inserts (2.8 mm holes) | Main board posts and arms |
| 11 | M2 x 4 button head screws | Main board (4), OLED (4), SHT31 (1), VEML7700 (2) |
| - | Thin foam or felt strip, about 41 x 8 mm, 1.5 mm thick | Under the clamp bar |
| - | Hot glue | Seal around the SHT31 wires in the base's slot |
| - | Soldering iron tip or insert tool | Setting the heat-set inserts |
| - | 3.2 mm (1/8 in) drill bit | Mounting holes in the header board (its own holes are about 1 mm): enlarge the grid holes at columns 1 and 22, rows 2 and 7, before cutting the short ends off (only 0.7 mm of board is left beside each one). The main board needs no drilling |

The button comes with its own nut.

## Status (2026-12-29): modeled, not printed yet

Checked in Fusion:
- all timeline features healthy, every sketch fully constrained, five printed
  parts of one solid each;
- no overlaps between the parts and the stand-ins. Tightest gaps: mux to the
  uprights 0.7 mm, SHT31 plugs to their slot 0.7, probe plugs to the slot 2.2,
  USB plug stand-in to its hole 2.5;
- the pot, with the screen in it, lowers over the base and both boards without
  touching, also 1 mm off center. At 2 mm off it touches. Loose wires aren't modeled;
- six parameter changes recompute without errors; see "Driving parameters" for
  the two that need a second value changed too.

**Print files** in `hardware/enclosure/print/` (3MF, millimeters, watertight),
already turned onto their print faces by `orient_3mf.py`:

| File | Prints | Size (mm) |
|---|---|---|
| `esplants_hub_pot.3mf` | upright; stands on a 2 mm ring, so a brim helps | 120 x 120 x 100 tall |
| `esplants_hub_base.3mf` | upright | 104 x 110 x 39.5 |
| `esplants_hub_saucer.3mf` | upright, with supports | 108 x 108 x 20 |
| `esplants_hub_soil_cap.3mf` | top face down | 115.4 x 115.4 x 5 |
| `esplants_hub_cable_clamp.3mf` | flat | 64 x 8 x 4 |
| `esplants_hub_oled_frame.3mf` | front face down (OLED test frame, not part of the enclosure) | 31.9 x 32.4 x 5.4 |

To re-export after a change: run the build script in Fusion, export each printed
component as 3MF into `print/`, then run `orient_3mf.py`.

Archive copy: `hardware/enclosure/esplants_hub_enclosure.f3d` (current). The copy
in Fusion's cloud ("ESPlants Hub Enclosure", Admin Project) is still an older wall
version.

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
| M2 machine screw | 1.6 / 1.8, 5 mm posts | SHT31 post, VEML posts | An M2 x 4 screw cuts its thread, holds firm | `m2_pilot_d` |
| M2 clearance | 2.4, through | clamp screw holes | An M2 screw slides through | `m2_clear_d` |
| M3 clearance | 3.4, through | base, saucer, cap and clamp holes | An M3 screw slides through | `screw_clear_d` |
| Button | 11.6 / 11.8, through | soil cap | The button threads in, nut tightens flat | `button_d` |
| M3 heat-set insert, sideways | 3.8 / 4.0 / 4.2, into the back of the wall | pot and saucer bosses | Insert goes in straight and flush, no bulge | `insert_hole_d` |
| M2 machine screw, sideways | 1.6 / 1.8, into the back of the wall | OLED holes | An M2 x 4 screw | `m2_pilot_d` (OLED shares it) |

Changing a value: edit it in `PARAMS` in `build_enclosure.py` (or Change
Parameters in the saved Fusion model), rebuild, re-export, and run
`orient_3mf.py`.

## Still open

1. The USB cable's plug: measure its plastic body against the 16 x 12 mm hole.
2. The 7 harness wires: their route changed, so check they reach from the header
   board's top edge to the main board, about 15 mm above it.
3. The probe cables' real thickness and bend between the slot and the clamp.
4. The OLED glass height (19.26 mm assumed): the gap below the glass should be
   4.54 mm if that's right.
