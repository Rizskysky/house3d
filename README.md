# house3d

Interactive 3D model of a two-storey Japandi-tropical house, built with three.js from a single data file.

Everything about the house lives in **`data/house.json`**. The viewer reads that file and builds the model, so a design revision is a change to numbers in one place.

## Run locally

The page loads `data/house.json` with `fetch`, so it needs an HTTP server (opening `index.html` directly from disk will not work):

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

three.js 0.160.0 is loaded from jsDelivr through the import map in `index.html`; no build step, no npm install.

## Deploy to GitHub Pages

Settings → Pages → Build and deployment → **Deploy from a branch** → `main` / `(root)`. The `.nojekyll` file keeps GitHub from processing the site.

## Project layout

```
index.html          page, controls, import map
data/house.json     the house: single source of truth
src/main.js         loads the data, wires the controls, deep links
src/geometry.js     house.json → three.js meshes (walls, openings, stairs, roofs, furniture, plants)
src/furniture.js    parametric furniture, fixtures, cars and plants, sized from each item's rect
src/textures.js     procedural material patterns (wood, plaster, stone, terrazzo, grass…), drawn on canvas
src/plan.js         2D floor plans (SVG, 1:100 on A4) and the door/window schedule
kontraktor.html     index of every contractor page, the one link from the 3D menu; finishing sections come from data/finishing.json, docs.html anchors are listed in the page
docs.html           contractor documents: summary, floor plans, front elevation + facade details, ceiling plans, power/data + lighting plans, panel diagram, door/window schedule, technical notes, renders (print to PDF)
finishing.html      contractor finishing guide: folding sections, search, copy, print; content in data/finishing.json, full notes and door/window table live from house.json
src/rainplan.js     site plan of gutters, downpipes and drains for the finishing guide
tools/finishing-svg.mjs  rebuilds the two pipe drawings in docs/img/finishing (run before the PDF script)
tools/finishing-pdf.cjs  rebuilds docs/panduan-finishing-kontraktor.pdf (the "Unduh PDF" file): run it after every change to finishing.html, data/finishing.json or the notes
lampu/              ceiling-lamp layout page: lamp plans per floor, positions in cm, reference images + image prompts per room (static; redo the images after a layout change)
src/facade.js       front facade (grooved plaster, balcony screen, optional black band): numbers shared by the model, plans, elevation and walk mode
src/elevation.js    front elevation, balcony section and facade details (SVG, true scale on A4)
src/service.js      service area sheet: canopy, drain runs and section (SVG)
src/stair.js        winder (anak tangga putar) geometry shared by the model, plans and walk mode
src/walk.js         first-person walk: collision and floor heights from house.json
src/viewer.js       renderer, sky, lights, shadows, ambient occlusion, day/night, camera, PNG snapshot
```

## Coordinates

All values are meters.

| Axis | Meaning | Range |
|---|---|---|
| `x` | west → east (0 = side-street edge) | 0 … 9 |
| `y` | back → front (0 = back boundary, 14 = front street) | 0 … 14 |
| `z` | height | lantai 1 at 0, lantai 2 at 3.45 |

A `rect` is always `[x0, y0, x1, y1]`. In three.js, `x → X`, `z → Y` (up), `y → Z`.

## Editing `data/house.json`

| Key | What it holds | Typical edit |
|---|---|---|
| `levels` | floor heights | change ceiling height |
| `materials` | `color`, `rough`, `metal`, `opacity`, plus optional `tex` (procedural pattern), `scale` (m per tile), `bump`, `env` (sky reflection strength) | retune a finish |
| `floors` | floor surfaces per room (`name` becomes the room label); optional `wallTile` {`mat`, `h`} tiles the room's walls up to `h` (skips doors, stops at window sills) | resize or rename a room, change a floor finish |
| `slabs` | floor-2 slab pieces (the gaps are the stair void) | move the stair void |
| `ceilings` | ceilings under the roof (`level`, `rect`, `z`, `t`), drawn while the roof is shown; with `cove` {`band`, `drop`, `raise`} a drop ceiling with a hidden LED strip; with `slot` {`sides` ('+x', '-x', '+y', '-y' or 'all'), `w`, `depth`} a flat ceiling with an LED slot that washes the wall | drop ceiling, LED at the ceiling edge |
| `walls` | centerline `a → b`, `kind` (`ext`, `int`, `boundary`, `low`), optional `h`, and `open` | move a wall |
| `walls[].open` | `at` (m from the wall's lower-coordinate end), `w`, `type`, `sill`, `head` | move or resize a door/window |
| `facade` | front facade: `grooves` (horizontal grooves: `pitch`, `w`, `d`, wall range `x`; continue on the gable named in `gable`, whose roof has `gableFront: "grooves"`), `band` (optional black steel band, not used now), `screen` (steel uprights on the balcony edge up to the roof line: `n` uprights, `fin` m wide and `depth` m deep, `rail`, `arms` to the ring beam (0 = no middle rail and no arms, otherwise the rail sits at `mid`), `returnN` uprights closing the east side, 0 = none), `balcony` (slab range `x`, front `edge`, glass `railing` height; the glass panes themselves are `boxes`) | change the groove spacing or the number of bars (keep the clear gap ≤ 10 cm) |
| `stairs` | flights (`dir`, `steps`, `z0`, `z1`), landings, `winders` (corner `rect`, inner-corner `pivot`, angles `a0`→`a1`, `steps`, `z0`, `z1`), rails | change the stair |
| `boxes` | furniture and small objects: `rect`, `z` (above the level), `h`, `mat`; with `type` (and `face`: `+y`/`-y`/`+x`/`-x`, the side its front points to) it is modeled by `src/furniture.js`, otherwise drawn as a plain box | move furniture |
| `prayerMats` | center, size, rotation toward qibla (degrees) | |
| `roofs` | `gable` (`over.side` / `over.end`, or per side `over.west` / `over.east`), `flat` (with optional `posts` and one `skylight` strip), `glass` canopy | change roof pitch or overhang |
| `lights` | `level`, `at` [x, y], `z`, `kind` (`down`, `pendant`, `up`), `power`, optional `color`, optional `fixtures` [[x, y], …] (several ceiling fittings drawn for one light); on in **Malam** | add a lamp |
| `facadeBands` | thin panels on wall faces; `circle: {y, z, d}` cuts a lit round recess; `slats: n`, `slatW`, `inset`, `backMat` make upright slats (along x), first and last flush with the edges | |
| `cars`, `plants` | position and size; plant `type`: `tree`, `shrub`, `bamboo`, `rhapis` (lady palm), `liriope`, `mondo` (`strip` = planted rect), `rock`, `fern`, `niwaki` (artificial pine, `base` = foot size), `pebbles` (`strip` + `keep` circles left open), `raked` (dry-garden gravel over `areas`, rings around `islands` `[x, y, rx, ry, ring width]`); `mound` on a `mondo` strip makes an oval mound; `wallX` keeps leaves off a wall | |
| `context` | `houses` (simple neighbor blocks), `ground` and `trees` outside the lot (toggle "Tetangga"; trees are left out of the cutaways). `clear` on a tree keeps its crown off the garden roof and house wall | |
| `notes` | technical notes for the contractor, grouped by `topic`, shown in docs.html | add a note |
| `electrical` | electrical design for docs.html: `circuits` (panel groups; `ess` = on the backup busbar), `points` (sockets, data, AC/WH points: `lv`, `at` on the wall centerline, `dir` facing the room, `h` box height, `t` type, `c` circuit), `switches` (`g` gangs, `two` = two-way partner), `lights` (`t` fixture type, `sw` switch+gang, `path` for LED strips), `scenes`, `notes`. Not used by the 3D viewer (night lamps stay in `lights`) | move a socket or a lamp |
| `cameras` | camera presets (`pos`, `target`, optional `fov`) shown as buttons; `group` picks the menu tab: `luar`, `taman`, `dalam` or `detail` | add a viewpoint |
| `walk` | walk-mode `start` and `spots` (`label`, `level`, `at` [x, y], `yaw` in degrees, 0 = facing the back, −90 = facing east) | add a place to jump to |

Furniture `type` values: `bed`, `wardrobe`, `openWardrobe`, `kitchen` (with worktop, optional `backsplash`), `wallCabinet`, `lowCabinet`, `tvConsole`, `tv`, `sofa` (`style: "ektorp"` = IKEA EKTORP rolled arms, with `arm` width, `seats`, `pillows`), `coffeeTable`, `diningTable`, `diningChair`, `desk`, `monitor`, `officeChair`, `shelf`, `bench`, `toilet`, `vanity`, `fridge`, `cooktop`, `sink`, `hood`, `microwave`, `riceCooker`, `nightstand`, `sideTable`, `floorLamp` (shade glows in Malam; add a `lights` entry for the light), `loungeChair`, `washer`, `laundrySink`, `dryingRack`, `mihrab`, `faucet`, `wudhuTap`, `wudhuStone` (foot stone), `wudhuBench`, `wudhuShelf`, `slotDrain`, `sunoko` (duckboard), `hoseTap`, `showerSet` (`model`: `zanru` or `onda`, `z` = mixer axis, `h` = pole above it), `grabBar`, `towelRail` / `swivelRack` (with `towels`), `towelRing`, `wallHook` (`n` pegs), `ledge` (thin wall shelf), `bidetSeat` (same rect as its toilet), `toiletBrush`, `squeegee`, `showerStool`, `bathMat` (for these, `z` = mounting height and `mat` = finish), `steppingStone`, `railing`.

Opening `type` values: `door` (gap; with `hinge` `start`/`end`, `side` ±1 and optional `leaf` material it gets a black frame and a leaf drawn open 90°; `closed: true` draws it shut except in the cut view and walk mode), `slide` (`panel`: `glass` or a material; with `leafW` it is one framed glass leaf hung on wall face `side` ±1, parking toward `park` `start`/`end`, `clear` m free when fully open and `gap` m free as drawn), `bifold` (`panels`, `out`: +1/−1 side the folded stack swings to), `sliding` (`leaves`: list of `fixed`/`slide` panes; fixed panes on the outer track toward `out`, slide panes drawn open behind the neighbouring fixed pane), `swing` (`leaves`: list of `fixed`/`swing` panes; swing leaves are drawn opened 180° toward `out`, flat against the neighbouring fixed pane), `window` (glass between `sill` and `head`; a `note` containing "kisi" adds wooden louvers; optional `lites` {`split`: transom height, `top`/`bottom`: panes left→right, `awning` or `fixed`; without `split` one row `top` fills the window; `grid` [cols, rows] adds glazing bars inside each pane}; optional `kind` is the type shown in the door/window schedule), `gate` (wooden slats), `opening` (plain gap).

## Notes on data types

Kitchen runs (`type: "kitchen"`): `flush: true` makes the worktop flush with the doors (the rect depth is then the worktop depth); `sinkAt` (m from the left end to the sink centre) with `sinkCut` [w, d] cuts the sink hole in the worktop. `backsplashH` sets the tile height (default 0.55 m) and `backsplashExt` runs it on past the right end into a corner. A `sink` with `bowl` [w, d, depth] and optional `notch` [w, d] (tap ledge) is drawn dropped into that hole, with the tap on the ledge.

Roster walls (`kind: "roster"`) are always built from nako blocks (20 × 20 cm, one turned fin each), the only roster type in the house, on the grid `"grid": [start, columns]`; `open` takes one `gate`, drawn as a steel leaf with the same turned fins; `cap` is a plastered ring beam above the blocks (inside `h`); `plinth` is the solid base height (0 = blocks from the floor up, gate slats full height); `baseMat` colours its posts and lintel; `nakoBands` holds the ventilation bands under the garden roof (`rows`, blocks per bay in `bays`, `frameMat` for sill and posts). A gable roof with `"tile": {"w", "l"}` is laid tile by tile (visible width × batten spacing). Furniture type `pot` is a tall round garden pot (put the tree in `plants`).

## Viewer controls

- **Lantai**: Semua, Lantai 1, Lantai 2. Single-floor views hide everything above and, with **Potong dinding**, cut the walls to 1.3 m so the rooms are visible.
- **Atap**, **Label ruang**, **Tetangga** toggles.
- **Suasana**: Pagi (morning sun from the east-south-east), Sore (±15.30, low sun from the west) or Malam (moonlight and the lamps in `lights`).
- **Kualitas**: Tinggi adds ambient occlusion and sharper shadows; Standar is lighter and is the default on phones.
- **Kamera** presets come from `cameras` in the data.
- **Simpan gambar** saves the current view as PNG.
- **Jalan-jalan**: first-person walk. Joystick (phone) or W A S D / arrows (desktop), drag to look, Shift to run; the menu jumps to a room. Walls, doors, furniture and stairs come from the data (fixed glass panes stay solid).
- Tap or click a room to see its name, size and area.
- **Render kualitas tinggi**: a 2560 px still (1920 px on phones) averaged over 32 frames (16 on phones) with sub-pixel jitter, a slightly moving sun for soft shadows and ambient occlusion; downloads as PNG.
- Deep links: `#<view>-<camera>[-sore|-malam]`, for example `#lt1-top`, `#all-corner-malam`, `#all-living-sore`.

## Roadmap

- v2 (done): material textures, sky and environment light, ambient occlusion, night mode with lamps, door leaves.
- v3 (done): modeled furniture, cars and plants; first-person walk; tap-a-room; high-quality still render.
- Documents (done): docs.html draws the plans and schedule from the same data. The renders in docs/img are still images: re-render them after a design change.
- Later: path-traced renders, glTF hero pieces.
