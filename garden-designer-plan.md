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

### A. Zoom and pan *(built)*
Built as described below. Notes: the mouse wheel always zooms (a trackpad two-finger swipe zooms too; pinch works as well); the view is shared by every drawing mode; plants, handles and labels keep their on-screen size while the plan scales. Corner taps and plant taps now register when the finger lifts, so a second finger can turn a touch into a pinch.
- **Gestures:** pinch (touch) and mouse wheel / Ctrl+wheel / trackpad pinch, always zooming toward the pointer. **Buttons:** +, −, Fit; keyboard `+`, `−`, `0` for Fit. **Pan:** drag empty canvas while selecting, two-finger drag, middle-mouse drag, or hold Space and drag (the last two work while drawing).
- **Range:** Fit-to-garden (1×) up to about 10×. Keep the plan partly in view when panning.
- **Model:** a view `{x, y, zoom}` in plan units drives the SVG `viewBox`. The existing `unit` (plan units per screen pixel) is derived from the view, so corner handles, hit areas, labels and footprint markers stay a constant screen size, and every pixel tolerance (close-shape tap, edge dots, snapping) keeps working at any zoom.
- **Rules:** the view is not part of undo and not saved; it resets to Fit when a garden is opened. A second finger landing cancels any in-progress stroke or corner drag. A tap that moves less than ~5 px still counts as a tap (deselect), a longer drag pans. Grid dots refine as you zoom (50 plan units at Fit; finer steps once scaled, matching the snap grid).
- **Accessibility:** buttons are 44 px targets with labels; zoom level announced to screen readers; reduced-motion respected (no animated zoom).

### B. Snapping *(built; see `snap.ts`, the Snap button beside the zoom buttons, and the `S` key)*
Built as described, with these differences from the first wording: alignment lines snap by distance from the line in screen pixels (10 px) instead of by 6°, because an angle swings the point by dozens of pixels far from the reference corner; and when a level or upright snap pins one direction, the other direction can still snap to a grid line, so measured lengths come out round. Not yet done: snapping plants, a right angle at the dragged corner itself, and snapping freehand strokes (that comes with shape recognition).
- **Snaps to** (priority order): existing corners (garden outline and other beds) → points on existing edges → horizontal/vertical and right-angle alignment to the previous corner or edge → grid. The grid uses real units once scaled (10 cm / 50 cm / 1 m, or 1 in / 6 in / 1 ft, chosen by zoom), otherwise the plan grid.
- **Applies to:** tapping corners, dragging corners, dragging an edge dot to add a corner, and straightening a recognised sketch. Not applied to plant placement.
- **Tolerance:** ~12–14 px for corners and edges, ~6° for angles, ~8 px for the grid, all in screen pixels so they scale with zoom.
- **Feedback:** a visible guide line or ring and a short label ("Level", "Square", "Corner") while a snap is active; the closing tap on the first corner always wins over other snaps.
- **Control:** on by default with a **Snap** toggle in the drawing tools (also in the phone toolbar); hold **Alt or Shift** (desktop) or **press and hold** (touch, ~400 ms) to place a point unsnapped. Setting remembered per device (browser storage, with a fallback if unavailable).
- **Edge cases:** the corner being dragged is excluded from its own snap candidates; a snap never produces a shape that fails `canClose`; snapping a bed corner onto the outline is allowed, so edges can meet exactly.

### C. Freehand shape recognition
- **Recognises:** rectangle/square, circle/oval, and straight-sided polygons (triangle, L-shape, other corner shapes). Anything else keeps today's simplified outline.
- **Behaviour:** the clean shape replaces the sketch immediately, with a clear **Keep my sketch** button (and normal undo) that restores the hand-drawn outline as one step. The button goes away on the next edit.
- **Method (pure functions, no libraries):** resample the stroke; require a closed loop; fit candidate shapes and compare normalised error: oriented bounding box for rectangles (squares when sides are within ~10%; rotation snapped to level when within ~10°, otherwise left rotated), least-squares ellipse for circles/ovals, simplify then straighten and square-up corners for polygons using the snapping helpers. Lowest error under a threshold wins; ties prefer the simpler shape.
- **Output:** ellipses are stored as a smooth polygon (about 32 corners) so dragging, adding corners, areas, labels and warnings work unchanged. The outline model stays "list of corners"; no new shape types in saved data, so nothing needs migrating.
- **Overlap with shape presets:** recognition covers sketching; presets still add one-tap templates and drag-to-size shapes.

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
