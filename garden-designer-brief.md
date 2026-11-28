# Garden & Landscape Designer
## Initial product brief

A gardener should be able to sketch the bed outside their window, explore what they could grow there, and see how a planting choice will fit before they buy anything. The app should work at a desk while planning and on a phone while standing in the garden.

## The first design session

1. **Draw the space.** Sketch the garden outline with a finger or mouse, or tap successive corners and close the shape. A small garden can start with a single bed. For a larger yard, draw and name individual beds inside the outline. Let users adjust edges and undo the last change.
2. **Give the drawing a scale.** Select a known edge and enter its real length in feet or metres. Users can keep sketching without a measurement. Once they add one, the plan can show mature plant widths and assess spacing.
3. **Describe each bed.** Select a bed and record its sunlight, soil type, and drainage. Allow “unknown” for each. Two beds on opposite sides of a house can have different conditions.
4. **Find a plant.** Search by common or botanical name. On a computer, keep the searchable catalogue beside the drawing so users can drag a result directly to a spot. On a phone, tapping **+** inside a bed opens the same catalogue in a bottom sheet. Choosing a plant returns the user to that bed to tap its exact location. The **+** route also works with a mouse.
5. **Review and adjust.** Preview the plant’s mature footprint at the chosen spot. Show any concerns, then let the gardener move it, choose another plant, or keep the placement. Save the plan so the gardener can reopen it and keep editing.

## The plant catalogue

The long-term goal is an extensive catalogue of flowers and other plants. For the first prototype, use a small collection with contrasting needs and growth habits so each interaction can be tested end to end.

| Information on each plant | How the gardener uses it |
| --- | --- |
| Common name, botanical name, cultivar, plant type | Find a specific variety or browse perennials, shrubs, grasses, herbs, and vegetables. |
| Sun exposure, suitable soils, moisture and drainage preferences | Compare growing requirements with the selected bed. |
| Mature height, spread range, and recommended spacing where known | Estimate how much room to leave and which plants might obscure others. |
| Bloom period, flower colour, and foliage characteristics | Plan a colour combination or find something that flowers at a particular time. |
| Antique botanical illustration | Recognize and compare plants in results, then open a large specimen view. |

Give each illustration a consistent field-guide treatment with fine ink contours, restrained hand-colouring, and enough detail to distinguish leaves, stems, and flowers. On the plan, use a simple top-down footprint at the correct scale. Selecting it reveals the illustration. Keep cultivar-specific dimensions and the source of the growing information alongside the plant record.

## What a placement warning should say

A warning should name the plant requirement, explain what conflicts with it at this spot, and suggest an action. Use an icon and a short text label alongside the visual highlight. Keep the placement editable and recheck it when the plant moves or a bed condition changes.

| Situation | Example feedback | Design behaviour |
| --- | --- | --- |
| Too little light | “This plant prefers full sun. Fence Bed is marked as shade.” | Offer to show plants suited to shade. |
| Too little room | “At its expected mature width, this shrub extends about 30 cm beyond the bed.” | Highlight the affected edge as the user moves the shrub. Check nearby plants as well, using recommended spacing when available. |
| Unsuitable soil or drainage | “This plant needs well-drained soil. You marked this bed as poorly drained.” | Identify the specific mismatch and offer plants suited to the recorded conditions. Check soil type separately against the plant’s tolerated types. |
| Missing information | “Add one measurement to check spacing.” | Show which check is pending. Still evaluate any conditions the gardener has supplied. |

Reserve a **warning** for a clear conflict with a known requirement. Use a **caution** for a possible issue, such as two mature spread ranges that may overlap. This leaves room for intentional overhangs and dense planting. A user can keep the plant and revisit the concern later.

## Phases

| Phase | What the gardener can do |
| --- | --- |
| 1 · Draw and plant | Create and save a scaled top-down plan, define beds, search illustrated plants, place them by dragging or tapping **+**, and see placement feedback. |
| 2 · Explore the landscape | Expand the catalogue and switch between the editable 2D plan and a 3D view of the same garden. Use the same plant positions, mature heights, and spreads so the user can examine sightlines from a patio or path. |
| 3 · Start from photos | Take or upload photos of the space. An AI model proposes bed outlines and the approximate locations and identities of existing plants. The gardener supplies a known measurement, reviews uncertain identifications, moves or removes suggestions, and confirms the result as an editable plan. |

## First prototype to test

Use a measured garden with two beds, one sunny and one shaded. Include a narrow corner and a shrub whose mature spread exceeds that corner. Ask a gardener to place a flowering plant from the desktop sidebar, add the shrub through **+** on a phone, and find a better spot for it. Leave soil type unknown in one bed.

The prototype succeeds if the gardener can complete both placement routes, explain the difference between a spacing conflict and an unchecked soil condition, and reopen the saved layout with their choices intact. The first catalogue decision is which region and plant groups to cover. A Southern Ontario starter collection is one option for testing locally.
