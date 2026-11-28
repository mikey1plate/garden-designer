# Garden Designer: product & build plan

## Context
The repo holds only `garden-designer-brief.md`. The brief defines a scaled, top-down garden planner. Gardeners draw beds, search an illustrated plant catalogue, place plants by drag or tap-**+**, and get warnings about sun, soil, drainage and spacing. It works on desktop and phone. Phases: 1 draw & plant, 2 3D view + bigger catalogue, 3 photo-to-plan AI.

## Decisions made
| Area | Decision |
| --- | --- |
| Platform | Web app first (responsive, installable PWA); wrap with **Capacitor** for iOS/Android later (also gives camera for Phase 3) |
| Stack | React + TypeScript; SVG/canvas for the 2D plan; three.js reserved for Phase 2 |
| Backend | **Supabase** (auth, Postgres, storage) for now. **Revisit later**: may need rework (e.g. dedicated search engine, R2/S3+CDN for heavy 3D models, egress costs) |
| Saving | Accounts + cloud sync from Phase 1; local cache so the app stays fast and works offline |
| Search speed | Download catalogue once, cache in IndexedDB, search in memory. Postgres full-text search as fallback when the catalogue outgrows the cache |
| Catalogue | Southern Ontario starter set, ~20-30 plants, mixing perennials, shrubs, grasses, herbs, vegetables, with contrasting sun/soil/drainage needs |
| Illustrations | Public-domain scans (e.g. Biodiversity Heritage Library), curated and given one consistent field-guide treatment |
| Later phases | Only keep the data model ready now: positions, mature heights and spreads in real units |

## Phase 1 rollout (steps, each demoable)
1. **Scaffold**: Vite + React + TS, Supabase project, auth, responsive shell (desktop sidebar / phone bottom sheet), CI.
2. **Draw**: freehand or tap-corners outline, edge editing, undo. *(Done.)*
   - **Shape presets (added requirement, to build):** a third drawing option alongside tap corners and freehand. Rectangle/square (drag corner to corner), circle/oval (drag out an ellipse, stored as a smooth many-cornered polygon), and templates such as an L-shape and a corner wedge (drop in, then drag corners to fit). Every shape becomes the same editable outline, so corner dragging, adding corners and undo work on it unchanged.
3. **Scale**: pick an edge, enter ft/m; unscaled plans still work. *(Done: stored as metres per plan unit, so moving corners keeps the scale.)*
4. **Beds**: named beds inside the outline; sun, soil, drainage each with an "unknown" option. *(Done: draw by corners, freehand or "use the whole garden"; beds coloured by sunlight; Start over moved to the garden outline details.)*
5. **Catalogue**: plant schema (names, type, sun/soil/moisture, height/spread/spacing, bloom, colour, illustration, source); ~20-30 seeded plants; instant search + type filters. *(Done: 27 plants with search, type filters and a specimen view. Open: every record is marked as draft data until checked against a reference such as a botanical garden plant database; illustrations are placeholder sketches until public-domain plates are sourced.)*
6. **Placement**: drag from sidebar (desktop); **+** in bed, then bottom sheet, then tap spot (phone and mouse); top-down footprint at mature spread; tap shows illustration. *(Done: footprints show the mature spread range at true scale, or a marker until the plan has a scale; plants stay inside beds; Keep / Choose another plant / Remove after placing; deleting a bed removes its plants.)*
7. **Warnings engine**: pure TS rules returning warning/caution/pending with a message and a suggested action (shade plants, etc.). Rechecks when a plant moves or a bed changes. Cases: light, room (bed edge and neighbours), soil/drainage, missing measurement. *(Done: bed-edge overhang is a warning when even the smallest mature spread spills over and a caution when only the top of the range does; neighbours are always a caution, using the average recommended spacing when both plants have one; unknown bed conditions are "not checked", never a warning.)*
8. **Save/sync**: plans in Supabase, local cache, reopen with choices intact. *(Done: autosave to the device, a My gardens list (open, new, rename, delete with confirmation, sample garden) that returning visitors land on, and account sync with Supabase written but not yet run against a real project. Setup: README and supabase/migrations/0001_plans.sql.)*
9. **Prototype test**: the brief's two-bed garden (sunny and shaded, narrow corner, oversized shrub, one bed with unknown soil). Success means both placement routes work, the user can explain a spacing conflict vs an unchecked soil condition, and the saved layout reopens intact.

## Later phases (high-level only)
- **Phase 2**: bigger catalogue, 3D view from the same plant data (glTF models in CDN storage, loaded on demand), sightlines from a patio or path.
- **Phase 3**: photo upload or camera (via Capacitor), AI proposes beds and plants, user confirms a measurement and reviews uncertain IDs.

## 3D on mobile (Phase 2 constraints)
- Plants are generated procedurally from height, spread and habit as low-poly meshes, using instancing, LOD, Draco/Meshopt and KTX2. Detailed glTF only for a few hero plants.
- Phones get a **hybrid preview**: an instant pre-rendered snapshot, upgraded to a live low-poly scene when the device can handle it, with auto quality tiers and a manual override.
- Low-poly style: **foliage cards** (low-poly body + layered leaf/petal cards) preferred. If too heavy on phones (transparency/overdraw), fall back to **ink-outlined low-poly**. Make the style swappable per quality tier.
- **Supporting roles:** illustrated **billboards** (flat cut-outs of the botanical plates) for distant plants as the lowest LOD level; **isometric diorama** look for the pre-rendered snapshot viewpoints on weak phones. Wireframe, gradient and voxel styles are not planned.
- Reference: comparison page at https://claude.ai/artifact/TyJdepRjRJaHQS5yVr4gsJ (private).
- Phase 1 plant schema should include a growth-habit field and an optional model reference.
- Phase 2 starts with a spike on a mid-range Android phone.

## App screens & interaction (decided)
- **Desktop:** canvas in the centre, searchable catalogue sidebar on the left (drag a result onto a bed), contextual bed/plant details panel on the right.
- **Phone:** full-screen canvas, bottom toolbar (draw, scale, beds, undo), and one bottom sheet that holds the catalogue (opened by **+** in a bed) and bed/plant details. After picking a plant the sheet closes and the user taps the exact spot.
- **First launch:** blank canvas with a short "draw your garden" prompt, plus two secondary options: open the sample garden, or open the project list. Returning users with saved plans land on the project list.
- **Warnings:** highlight and icon plus a short text label on the plant on the canvas, and a feedback card naming the requirement, the conflict at this spot and a suggested action (e.g. "show shade plants"). Keep the placement editable and recheck on move or bed change. Warning = clear conflict with a known requirement; caution = possible issue; pending = missing info.
- Same components serve both layouts; only the container changes (sidebar vs bottom sheet), and the **+** route works with a mouse too.
- Accessibility: icon + text label with colour, keyboard-operable placement, touch targets of 44px or larger.

## Open items
- **Backend rework risk** (Supabase may not suit large 3D model delivery or very large catalogue search).
- Curating and styling the illustrations is the biggest non-code task.
- Cost: free tier for prototype; roughly $25/month once real users arrive (verify current pricing).

## Verification
Run the app locally on desktop and a phone-sized viewport. Unit-test the warnings engine with the brief's example cases. Run the step 9 prototype scenario end to end.
