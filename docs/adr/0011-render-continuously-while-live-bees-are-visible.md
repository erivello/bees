# 0011. Render continuously while live bees are visible, on the same tiered budget

- Status: Accepted
- Date: 2026-12-13
- Supersedes: 0010
- Superseded by: —

## Context
ADR 0010 set the performance budget (30 FPS on the reference phone, a Xiaomi Redmi Note 12 Pro 5G, also on the WebGL 2 fallback; 60 FPS on desktop), four quality tiers picked automatically and overridable in the settings, and render on demand: when nothing moves, the app does not redraw. Phase 3 puts about 1000 bees per face on the held frame and simplified bees on the top bars of open boxes, on a super set down on the ground and on frames on the rack. The user chose bees that keep moving, like a real colony, so a scene with bees in view is never at rest. Pausing them would save battery but look wrong.

## Decision
We will keep the four quality tiers, the automatic choice with override, and the budget of 30 FPS on the reference phone (also on WebGL 2) and 60 FPS on desktop, for every tier. We will render on demand when no live bees are in view, and render continuously while live bees are visible: a frame in hand, an open box, a super on the ground or frames on the rack within the view.

## Alternatives considered
- **Bees stop after a few seconds without interaction** — keeps render on demand, but a frozen colony looks wrong.
- **Continuous rendering capped at 30 FPS while bees are visible** — saves battery on desktop, but gives up the 60 FPS desktop budget.
- **Same quality everywhere, simple graphics for everyone, three tiers, best effort without WebGPU** — rejected for the reasons in ADR 0010.

## Consequences
- Every visual feature declares what it does at each tier; the tier table lives in the SPEC and PRD.
- The Minimum tier exists to keep 30 FPS on the WebGL 2 fallback and on slow devices.
- With the hive closed and no bees in view, the scene draws nothing at rest; with bees in view it draws every frame, so battery and heat on phones follow from the bee count and detail per tier.
- The benchmark and the debug overlay measure the scene with bees in view; "at rest" checks apply only with no bees in view.
- Performance is verified by measurement on the reference phone before a phase closes, and by CPU/GPU throttling in Chrome during development.
- Automatic tier choice and any downgrade at runtime are technical choices tuned by measurement.
- A feature that cannot meet the budget at some tier is a defect, not an accepted regression.
