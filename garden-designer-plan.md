# Garden Designer: product & build plan

## Context
The brief (`garden-designer-brief.md`) defines a scaled, top-down garden planner: gardeners draw beds, search an illustrated plant catalogue, place plants by drag or tap-**+**, and get warnings about sun, soil, drainage and spacing, on desktop and phone. Phases: 1 draw & plant, 2 3D view + bigger catalogue, 3 photo-to-plan AI.

Phase 1 steps 1–8 are built and pushed (`app/`, branch `claude/zen-dirac-m2o0ck`). This update adds three drawing features that came out of using the app: **zoom/pan**, **freehand shape recognition** and **snapping**. They extend step 2 (Draw) and change how every canvas interaction measures distance.

## Decisions made
| Area | Decision |
| --- | --- |
| Platform | Web app first (responsive, installable PWA); wrap with **Capacitor** for iOS/Android later (also gives camera for Phase 3) |
| Stack | React + TypeScript; SVG for the 2D plan; three.js reserved for Phase 2 |
| Backend | **Supabase** (auth, Postgres, storage) for now. **Revisit later**: may need rework (dedicated search engine, R2/S3+CDN for heavy 3D models, egress costs) |
| Saving | Autosave on device; accounts + cloud sync when signed in (sync written, untested until a Supabase project is connected) |
| Catalogue | Southern Ontario starter set, 27 plants; data is draft until checked against a reference; placeholder sketches until public-domain plates are sourced |
| Later phases | Keep the data model ready: positions, mature heights and spreads in real units |

## Phase 1 rollout
1. **Scaffold** *(done)*
2. **Draw** *(done)*: tap corners, freehand, edge editing, undo. Still to build: shape presets (rectangle/square, circle/oval, L-shape and corner-wedge templates; drop in, then drag corners) and the three features below.
3. **Scale** *(done)* · 4. **Beds** *(done)* · 5. **Catalogue** *(done)* · 6. **Placement** *(done)* · 7. **Warnings** *(done)* · 8. **Save/sync** *(done; sync untested)*
9. **Prototype test** *(to run with a real gardener)*: the brief's two-bed garden. Success means both placement routes work, the user can explain a spacing conflict vs an unchecked soil condition, and the saved layout reopens intact.

## New drawing features (decided)

### Build order: zoom, then snapping, then recognition
Zoom comes first because snapping tolerances are measured in screen pixels and recognition shares the snapping helpers.

### A. Zoom and pan *(built; see `viewport.ts` and the zoom controls)*
- **Gestures:** pinch (touch) and mouse wheel / Ctrl+wheel / trackpad pinch, always zooming toward the pointer. **Buttons:** +, −, Fit; keyboard `+`, `−`, `0` for Fit. **Pan:** drag empty canvas while selecting, two-finger drag, middle-mouse drag, or hold Space and drag (the last two work while drawing).
- **Range:** Fit-to-garden (1×) up to about 10×. Keep the plan partly in view when panning.
- **Model:** a view `{x, y, zoom}` in plan units drives the SVG `viewBox`. The existing `unit` (plan units per screen pixel) is derived from the view, so corner handles, hit areas, labels and footprint markers stay a constant screen size, and every pixel tolerance (close-shape tap, edge dots, snapping) keeps working at any zoom.
- **Rules:** the view is not part of undo and not saved; it resets to Fit when a garden is opened. A second finger landing cancels any in-progress stroke or corner drag. A tap that moves less than ~5 px still counts as a tap (deselect), a longer drag pans. Grid dots refine as you zoom (50 plan units at Fit; finer steps once scaled, matching the snap grid).
- **Accessibility:** buttons are 44 px targets with labels; zoom level announced to screen readers; reduced-motion respected (no animated zoom).

### B. Snapping *(built; see `snap.ts`, the Snap button beside the zoom buttons, and the `S` key)*
- **Snaps to** (priority order): existing corners (garden outline and other beds) → points on existing edges → horizontal/vertical and right-angle alignment to the previous corner or edge → grid. The grid uses real units once scaled (10 cm / 50 cm / 1 m, or 1 in / 6 in / 1 ft, chosen by zoom), otherwise the plan grid.
- **Applies to:** tapping corners, dragging corners, dragging an edge dot to add a corner, and straightening a recognised sketch. Not applied to plant placement.
- **Tolerance:** ~12–14 px for corners and edges, ~6° for angles, ~8 px for the grid, all in screen pixels so they scale with zoom.
- **Feedback:** a visible guide line or ring and a short label ("Level", "Square", "Corner") while a snap is active; the closing tap on the first corner always wins over other snaps.
- **Control:** on by default with a **Snap** toggle **beside the zoom buttons on the canvas** (desktop and phone; the phone toolbar is already full) and the `S` key; hold **Alt or Shift** (desktop) or **press and hold** (touch, ~400 ms before lifting or moving) to place a point unsnapped. Setting remembered per device (browser storage, with a fallback if unavailable).
- **Edge cases:** the corner being dragged is excluded from its own snap candidates; a snap never produces a shape that fails `canClose`; snapping a bed corner onto the outline is allowed, so edges can meet exactly.

#### Snapping: implementation (next up)
- **`app/src/drawing/snap.ts` (new, pure):** `snapPoint(p, ctx)` returns `{ point, guides, label } | null`. `ctx` holds `unit` (plan units per screen pixel, from the zoom work), the other shapes' corners and edges (garden outline plus closed beds), alignment references (the adjacent corners and the edge before each), `avoid` points, and the grid step. Priority: corner → edge → alignment → grid. `gridStepFor(unit, scale)` picks the step for both snapping and the grid dots, so the dots you see are the points you snap to.
- **Alignment rules:** level (horizontal) and upright (vertical) lines through a reference corner; both can apply at once from two references (finishing a rectangle); a right-angle line to the reference's previous edge applies only when no level/upright snap does. Tolerances are screen pixels × `unit`: corners 14 px, edges 12 px, alignment lines 10 px (a pixel distance from the guide line, not 6°, which would swing by 50 px a long way from the reference; the 6° in the earlier wording is replaced), grid 8 px. No alignment snap within 12 px of the reference itself.
- **Grid step:** once scaled, the smallest step from 5 cm/10 cm/25 cm/50 cm/1 m/2 m/5 m/10 m (or 1 in, 6 in, 1 ft, 2 ft, 5 ft, 10 ft in feet) that is at least 28 px on screen; unscaled, the plan grid halving/doubling from 50 units. Dots move to the grid points (pattern offset) so they match.
- **Where it applies in `GardenCanvas.tsx`:** `runTap` (adding a corner, after the first-corner close check, which keeps priority); the mouse hover preview line (shows the snapped spot and guide before clicking); `onPointerMove` while dragging a corner or a freshly inserted edge corner (refs are the neighbours; the dragged corner's own old position is excluded). Not applied to keyboard nudges, plant placement or panning. A snap that would land on a reference corner (zero-length edge) is ignored.
- **Bypass:** `e.altKey || e.shiftKey` on pointer events; for touch, a timer started at pointer-down that is cancelled if the finger moves more than the tap slop; if it fires, that tap or drag is unsnapped and the guide stays hidden.
- **Feedback:** dashed guide lines from the reference, a ring on corner/edge snaps, and a small label ("Corner", "On edge", "Level", "Upright", "Square", "Grid") near the point, in the accent colour with the paper-coloured halo used by other labels; drawn from the same non-scaling stroke style, so they look right at any zoom. No screen-reader announcement for transient guides (shortcut noted; the final shape is announced as before).
- **Toggle:** a **Snap** button (`aria-pressed`, keyboard `S`) in the `.zoom-controls` group; state in `GardenCanvas`, persisted under `garden-designer:snap` in `localStorage` inside try/catch, default on.
- **Not in this step (named so it isn't forgotten):** snapping a plant to a bed edge or other plants; a right-angle snap at the dragged corner itself (circle through its two neighbours); snapping freehand strokes, which comes with shape recognition; per-corner length/angle readouts while dragging.
- **Tests, unit (`snap.test.ts`):** priority order when several snaps are in range; tolerance scales with `unit` (the same plan distance snaps when zoomed out and not when zoomed in far enough); level, upright and both together from two references; square to the previous edge, but only when no level/upright applies; `avoid` rejects a snap onto a reference; grid step ladders for metric, feet and unscaled, never closer than 28 px; null when nothing is in range.
- **Tests, browser (`snap-test.js`):** corners tapped slightly off level/upright land exactly level/upright (polygon points equal); Snap off or Alt held leaves them as tapped; a bed corner dragged near an outline corner lands exactly on it, and near the outline edge lands on the edge; grid snapping once scaled gives round lengths in the edge labels; guides and label appear while hovering and are gone after; touch press-and-hold (Chrome touch emulation) places an unsnapped corner; snapping still works at 10× zoom; toggle persists across reload; every earlier browser test (draw, scale, bed, catalogue, place, warn, save, zoom) still passes.

### C. Freehand shape recognition *(built; see `recognise.ts`, `snapShape` in `snap.ts` and the Keep my sketch button)*
Built as described, with these differences: a polygon is accepted when it has 3 to 8 corners after dropping gentle bends and follows the sketch closely (the earlier "reject any gentle bend" rule refused sloppy but real polygons, and a plain corner cap of 12 let curves through); 32-corner shapes show only some corner handles until they are far enough apart on screen. Measured on 60 random wobbly strokes per shape: rectangles, circles, ovals, L-shapes and trapezoids were recognised 60/60 at light wobble and 53 to 60 at heavy wobble; kidney-shaped and scalloped outlines were never cleaned up. Not done: rotated polygons keep their measured angles (only level ones are squared up), and rectangle sizes are not rounded to the grid.

(Original design follows.)
- **Recognises:** rectangle/square, circle/oval, and straight-sided polygons (triangle, L-shape, other corner shapes). Anything else keeps today's simplified outline.
- **Behaviour:** the clean shape replaces the sketch immediately, with a clear **Keep my sketch** button (and normal undo) that restores the hand-drawn outline as one step. The button goes away on the next edit.
- **Method (pure functions, no libraries):** resample the stroke; require a closed loop; fit candidate shapes and compare normalised error: oriented bounding box for rectangles (squares when sides are within ~10%; rotation snapped to level when within ~10°, otherwise left rotated), least-squares ellipse for circles/ovals, simplify then straighten and square-up corners for polygons using the snapping helpers. Lowest error under a threshold wins; ties prefer the simpler shape.
- **Output:** ellipses are stored as a smooth polygon (about 32 corners) so dragging, adding corners, areas, labels and warnings work unchanged. The outline model stays "list of corners"; no new shape types in saved data, so nothing needs migrating.
- **Overlap with shape presets:** recognition covers sketching; presets still add one-tap templates and drag-to-size shapes.

### D. Plant sizes that match the plant details (requested; built before recognition)
**What you asked for:** the size of a placed plant should match its details (a rosebush much bigger than a pansy), with sizes taken from a database or existing data source, and estimated only when none can be found.

**What exists today:** footprints already use each plant's mature spread once the garden has a measurement. Before a measurement every plant is the same 10 px marker, so differences vanish. The catalogue values are my own draft, not from a source, and there is no rose or pansy (you chose not to add plants in this change).

**What the research found (sources at the end; none confirmed against a live response):**
- **Trefle** (free token, about 450,000 plants, database CC-BY-4.0): documents `average_height` and `maximum_height` in cm; I found no documented spread field, only `planting_spread_value` ("average spreading"); coverage varies by species and missing values are null. Species-level, not cultivar-level.
- **USDA PLANTS** (public domain): "Height at Maturity" in feet, mostly native species, species-level; no mature spread field found.
- **Perenual** (API key): care data; free-tier limits and whether it returns dimensions could not be confirmed.
- **No open source with per-cultivar mature spread was found.** Spread is the number the footprint needs, so most footprints will use an estimate from height unless a spread value is found or entered by hand.

**Design: one size per plant with a recorded source, found in this order**
1. **Reference:** a value checked by hand against a named reference (what "verified" will mean for size).
2. **Database:** a value fetched from Trefle (height; spread if the record has one), stored with its source, URL and fetch date.
3. **Estimate:** spread from height by growth habit (shrub 1.0×, perennial 0.6×, grass 0.6×, herb 0.7×, vegetable 0.5×); height from the type's typical value when height is also missing. Marked as an estimate everywhere it is shown.
- The 27 existing plants keep their draft values and are labelled **draft** until a database or reference value replaces them.
- **Fetching:** a script `app/scripts/fetch-sizes.mjs` (Node, no dependencies; needs your free `TREFLE_TOKEN` and network, so I cannot run it here) looks up each plant by botanical name, reads whatever height and spread fields the response has, and writes `app/src/catalogue/sizes.generated.json` with source and date. The app reads that file, so there are no network calls or secret keys in the browser. The parser is defensive about both documented field shapes and logs anything it does not recognise; it is unit-tested on sample shapes only, not a live response. Species-level matches for cultivars (for example 'Annabelle') are flagged "species size, cultivar may differ".
- **Shown to the gardener:** the plant's details and specimen view say where the size came from ("Size: Trefle, species level", "Size: draft", "Size: estimated from height") and the footprint's diameter ("Shown 1.8 m across").

**Before a measurement (default chosen because the question was not answered; easy to change):** footprints are drawn at true relative size using an assumed scale of 15 m across the plan window, with dashed outlines and the note "Sizes are estimates until you add a measurement". Room and spacing checks still wait for a real measurement, as the brief says. The fixed 10 px marker is removed.

**Implementation:**
- `app/src/catalogue/size.ts` (new, pure): `footprintRadius(plant, metresPerUnit)`, `ASSUMED_METRES_PER_UNIT = 0.015`, `estimateSize(type, heightCm?)`, `resolveSize(raw, generated)` with the source precedence above, `sizeSourceLabel`.
- `app/src/catalogue/plants.ts`: raw records may omit `spreadCm`/`heightCm` and carry `sizeSource`; `PLANTS` is the resolved list so every existing caller keeps working (`concerns.ts`, `CataloguePanel.tsx`, `Panels.tsx`).
- `GardenCanvas.tsx`: `radius()` uses `scale?.metresPerUnit ?? ASSUMED_METRES_PER_UNIT`; an invisible hit circle of at least 12 px so a small plant stays easy to tap and drag while its drawn size stays true; remove `UNSCALED_FOOTPRINT_PX`.
- `Panels.tsx`, `CataloguePanel.tsx`: size source line and "shown across" text; update the unscaled hint text.
- **Tests, unit (`size.test.ts`):** the footprint radius of any two catalogue plants is in the ratio of their mature spreads; radius scales inversely with the scale; precedence reference > database > estimate; estimates by habit; missing height falls back to the type's typical value; the label for each source; fetch parser on both documented shapes plus nulls, ranges (maximum only), unit conversion (in, ft, cm, m) and unmatched names.
- **Tests, browser (`size-test.js`):** in a new unmeasured garden a hydrangea footprint is the right multiple of a coneflower's (by catalogue spread), with dashed outlines and the estimate note; after Scale the same plants are redrawn at the real size and checks begin; a tiny plant can still be tapped and dragged; the details panel shows the source and "shown across". Every earlier browser test still passes.
- **Not in this change:** adding roses or annuals; looking up sizes while the app runs; USDA PLANTS bulk import (possible later source for height); an editor for correcting a plant's size.

**Build order for the two pending changes:** D first (small, and recognition's tests place plants), then recognition (section C). **Status: D is built and pushed; recognition (section C and its implementation notes below) is the only item left, unchanged from the approved plan.**

#### Recognition: implementation (next up)
- **Entry point:** `shapeFromStroke(stroke, unit)` in `app/src/drawing/recognise.ts` returns `{ outline, sketch, kind }` or `null` (too small). `sketch` is today's `fromStroke` result (kept for **Keep my sketch**); `outline` is the cleaned shape, or the same as `sketch` with `kind: null` when nothing is recognised. `GardenCanvas.onPointerUp` calls it instead of `fromStroke`; `fromStroke` and `simplify` in `outline.ts` stay as the fallback and are not removed.
- **Closed loops only:** a stroke counts as closed when its end is within 15% of its path length of its start. Open strokes keep today's behaviour (simplified and closed, no cleanup, no offer).
- **Method:** resample the closed loop to 64 evenly spaced points, then score three candidates by normalised error. **Rectangle:** minimum-area oriented box (sweep the angle in 2° steps); error is mean distance to the box outline relative to its size; all four corners must have nearby points; a box within 10° of level is made level, and one with sides within 10% of each other becomes a square. **Ellipse:** principal axes of the points, then mean |radius − 1|; a circle when the axes are within 12%; an axis within 10° of level is made level. **Polygon:** `simplify` the loop, then require 3 to 12 corners and straight sides, merge corners whose turn is under 8°, and straighten by treating edges within 8° of level or upright as exactly level or upright (union-find over corner indices, then average each group's coordinate), which also makes an L-shape's angles exactly 90°. Rotated polygons keep their measured angles (shortcut: right angles are only enforced when the shape is level; upgrade if people draw rotated L-shapes). Pick the lowest error under its threshold; a four-corner polygon only becomes a rectangle when the box fits; shapes with more than 12 corners (a kidney bed, a wavy border) stay freeform exactly as today.
- **Output:** ellipses become a 32-corner polygon with a corner on each axis; everything is clamped to the plan; if straightening would collapse an edge or leave under `MIN_AREA`, fall back to the unstraightened simplified polygon. Thresholds are constants at the top of the file, calibrated by the unit tests.
- **Snapping after clean-up (default chosen; easy to change):** when Snap is on and not bypassed (Alt/Shift or a held touch), the cleaned shape is moved as a whole, never bent, by the single best corner/edge snap among its corners to the outline and other beds, otherwise by the nearest grid snap once the plan is scaled. New pure `snapShape(points, ctx)` in `snap.ts` reuses `snapPoint` with no alignment references. Not in this step: rounding a rectangle's width and height to grid sizes.
- **Keep my sketch:** after a recognised shape, the status row says "Cleaned up as a rectangle" (or square, circle, oval, triangle, straight-sided shape) with a **Keep my sketch** button. It replaces the shape with `sketch` as one undo step, and goes away on any other edit, undo or selection change (the offer is only valid while the plan is the exact object produced by the clean-up). Works for the garden outline and for beds; the bed details sheet on phones opens as before.
- **Risks to check by eye:** 32 corner handles on a small circle will overlap; if it looks cluttered at Fit, show handles on every fourth corner until zoomed in. Thresholds that are too eager would clean up intentional free shapes; the freeform cases in the tests guard that.
- **Tests, unit (`recognise.test.ts`):** seeded noisy strokes (about 3% jitter) for an axis-aligned rectangle, a square, a rectangle rotated 30° that stays rotated with right angles intact, one tilted 5° that becomes level, a circle, a rotated oval, a triangle, a level L-shape (exact 90° angles, equal coordinates on shared edges) and a trapezoid that must not become a rectangle; ellipse output has 32 corners and an area within 2% of π·a·b. Must not be recognised: a scribble, an open arc, a kidney-shaped blob, a wavy outline, a tiny loop. Plus `snapShape` tests: moves rigidly (all distances between corners unchanged), snaps onto a corner, does nothing when no snap is in range.
- **Tests, browser (`recognise-test.js`):** a mouse-drawn wobbly rectangle gives four level/upright corners; a circle gives a smooth 32-corner shape; a triangle gives three; **Keep my sketch** restores the original corner count and is one undo step; the offer disappears after any edit; Snap off cleans up without moving the shape; a bed sketched against the garden's corner meets it exactly; a phone-size touch sketch works; a freeform kidney sketch is left as today. Every earlier browser test still passes.

### Critical files
- `app/src/drawing/viewport.ts` (new): view maths, zoom-at-point, clamp, fit. Tests.
- `app/src/drawing/snap.ts` (new): snap candidates and priorities, guides, tolerances, bypass. Tests.
- `app/src/drawing/recognise.ts` (new): resample, fits, scoring, straighten. Tests with seeded wobbly strokes.
- `app/src/drawing/outline.ts`: `fromStroke` calls recognition first and falls back to `simplify`; returns whether the result was recognised, plus the original.
- `app/src/drawing/GardenCanvas.tsx`: view state and `viewBox`, wheel/pinch/pan handlers, snap preview and guides, Keep-my-sketch state; reuse `toPlan`, `unit`, `commit`/`commitFrom`.
- `app/src/App.tsx`, `app/src/index.css`: Snap toggle, zoom controls, guide styles.
- `garden-designer-plan.md` (repo copy of this plan): update to match.

### Verification
- **Unit tests:** zoom keeps the point under the pointer fixed; clamping and Fit; snap priorities, tolerances at different zoom levels, bypass, never snapping a point to itself; recognition on noisy rectangles, squares, circles, ovals, triangles and L-shapes, plus scribbles and open strokes that must not be "recognised".
- **Browser tests** (Playwright, desktop and phone sizes): wheel and pinch zoom toward the pointer; pan by empty-canvas drag, two fingers and Space; draw and place plants while zoomed; snap guide shows and Alt overrides it; sketch a wobbly rectangle and a circle, see them cleaned, then **Keep my sketch** and undo; earlier step 2–8 tests still pass.
- **By hand:** try touch pinch/pan and press-and-hold on a real phone.

## 3D on mobile (Phase 2 constraints)
- Plants generated procedurally from height, spread and habit as low-poly meshes, using instancing, LOD, Draco/Meshopt and KTX2. Detailed glTF only for a few hero plants.
- Phones get a **hybrid preview**: an instant pre-rendered snapshot, upgraded to a live low-poly scene when the device can handle it, with auto quality tiers and a manual override.
- Style: **foliage cards** preferred; fall back to **ink-outlined low-poly** if too heavy; illustrated **billboards** for distant plants; **isometric diorama** look for phone snapshots. Reference: https://claude.ai/artifact/TyJdepRjRJaHQS5yVr4gsJ (private).
- Phase 1 plant schema should include a growth-habit field and an optional model reference. Phase 2 starts with a spike on a mid-range Android phone.

## App screens & interaction (decided)
- **Desktop:** canvas in the centre, catalogue sidebar left (drag a result onto a bed), details panel right.
- **Phone:** full-screen canvas, bottom toolbar, one bottom sheet for catalogue and details.
- **First launch:** blank canvas with a "draw your garden" prompt, plus sample garden and My gardens. Returning users land on My gardens.
- **Warnings:** badge and label on the plant plus a feedback card with a suggested action. Warning = clear conflict; caution = possible issue; pending = missing info.
- Accessibility: icon + text label with colour, keyboard-operable placement, touch targets of 44 px or larger.

## Open items
- **Backend rework risk** (Supabase may not suit large 3D model delivery or very large catalogue search); account sync untested until a project is connected.
- Plant data needs checking against a reference; illustrations still to source.
- Zoom, snapping and recognition need testing by hand on a real phone.
- Shape presets still to build; undo history is not saved between visits.
- Cost: free tier for prototype; roughly $25/month once real users arrive (verify current pricing).
