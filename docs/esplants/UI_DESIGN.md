# ESPlants: visual design

**Subject:** soil moisture in Lisa's houseplants. **Audience:** Lisa, mostly on
her phone, plus the nerd who wants every curve. **Primary job:** tell her which
plant to water, then let her dig as deep as she likes.

The brand is fixed: Garden Manager's cream, moss and soil palette, Playfair
Display and DM Sans. The Houseplants pages should feel like the same app, so
the distinct choices go into what is new: how moisture is drawn, how the page
speaks, and the instrument layer for the charts.

## The one bold thing: moisture drawn as soil

Wet soil is dark; dry soil is pale. A pot dries **from the top down**. So each
plant carries a **soil column**: a narrow cut-away of the pot whose dark, damp
band sinks as it dries, over pale dry soil, with a dashed line at the plant's
watering threshold. It replaces the generic progress bar everywhere moisture is
shown as a level (cards, detail header, hub channels). It is true to the
physics, readable at a glance, and nobody else's widget.

Everything around it stays quiet.

## Tokens

### Color

Existing brand (unchanged): `--soil #3b2a1a`, `--moss #4a6741`, `--sage #8aaa7b`,
`--sprout #b5cc8e`, `--cream #f5f0e8`, `--sky #d4e8c2`, `--accent #c8742a`.

New, defined in `houseplants.css`:

| Name | Hex | Use |
|---|---|---|
| `--hp-wet` | `#5b3d26` | Damp soil in the soil column; the moisture line on charts |
| `--hp-dry` | `#e8d9c0` | Dry soil above the damp band |
| `--hp-sun` | `#d39b2c` | Light and DLI |
| `--hp-air` | `#5f8590` | Humidity and VPD (a cool slate, the only blue-ish tone) |
| `--hp-warm` | `#b4583c` | Temperature |
| `--hp-soon` | `#f3e6c4` / `#7a5a12` | "Water soon" chip, between OK green and urgent orange |

Status chips reuse the app's existing badges: Needs water = `badge-orange`,
Water soon = new soon chip, OK = `badge-green`, No data = `badge-gray`.

### Type

- **Playfair Display:** page titles, plant names, the big moisture number on the
  detail page (its figures are part of the personality).
- **DM Sans:** everything else. Data uses `font-variant-numeric: tabular-nums`
  so columns of readings line up. No monospace.
- Scale (rem): 2 title / 1.25 plant name / 1.1 section title / 0.95 body /
  0.8 meta. Weights 400 and 500 for DM Sans, 700 for Playfair names.

### Layout

PlantList, phone (left-aligned, single column):

```
Houseplants
Calathea and Monstera need water.
Last reading 12 min ago

Needs water
┌─┬──────────────────────────────────┐
│░│ Calathea                    28%  │
│░│ Kitchen                          │
│▓│ ╲╱╲___╱‾‾╲__  (7 days)   dry now │
│▓│ watered 4 days ago               │
└─┴──────────────────────────────────┘
Water soon
  ...
Doing fine
  ...
```

Desktop (≥720 px): the same groups, cards in two columns.

- Left-aligned text; numbers right-aligned so the eye can run down the column.
- Groups are real information (the sort order made visible), so they get the
  app's existing section title style, not decorative labels.
- The headline is a sentence, not a row of stat tiles: the most characteristic
  thing in this world is "who needs water", so the page opens by saying it.

## Principles

1. **Moisture reads as soil:** dark means wet, and it recedes downward.
2. **Sentences first, numbers second, raw data on request.**
3. **Same app, new instrument:** borrow Garden Manager's cards, badges and type;
   spend novelty only on the soil column and the charts.
4. **Honest data:** gaps stay gaps, estimates say "est.", missing probes say
   what to do next.
5. **Motion only answers actions** (expanding a section, saving). No entrance
   animations; the soil column does not animate on load.

## Review against the brief

What a generic version would have done, and what changed:

- **Stat-tile row** (big number, small label) as the hero → replaced with a
  plain sentence naming the plants that need water. Garden Manager's Home page
  already uses tiles; repeating them would make this page feel copied.
- **Horizontal progress bar** for moisture → replaced with the soil column,
  which encodes the real thing (top-down drying, dark wet soil).
- **Middle-dot meta strings** ("Kitchen · watered 4 d ago") → separate lines.
- **Rainbow chart palette** → four muted tones, each tied to a physical thing
  (soil, sun, air, warmth), harmonized with the brand.
- **Card on everything** → cards only for plants (the things you tap);
  sections and headers sit directly on the page.

## Brand mark

The ESPlants icon (`brand/ESPlants-icon-black.svg`): a pot with a stem and two
leaves, one continuous line. In code it is `components/EsplantsMark.jsx`, drawn
in `currentColor`.

- **Main nav:** icon + "ESPlants" replaces "🪴 Plants", sized to match the emoji
  on the other links (1.4em). At that size the line is pinned to 1.6 px so it
  doesn't thin out to nothing.
- **First run:** a 96 px mark in `--sage` above "No houseplants yet."
- **Copy:** the device is "your ESPlants hub" everywhere the hub is mentioned.
- Not used as decoration elsewhere: the soil column stays the one bold element.

## Notes for later passes

- Detail page: the big Playfair moisture number next to a tall soil column is
  the header; cycle ghosts in `--hp-wet` at low opacity.
- Live probe page may earn a darker "instrument" treatment; decide when built.
