# 0010. Adaptive quality tiers against a fixed performance budget

- Status: Superseded
- Date: 2026-12-03
- Supersedes: —
- Superseded by: 0011

## Context
The simulator must run on mid-range Android phones and on desktop computers. Until now "mobile performance" was a requirement without numbers (SPEC §12). The user set the budget: at least 30 FPS on the reference phone, a Xiaomi Redmi Note 12 Pro 5G, and 60 FPS on desktop. The 30 FPS also apply on devices without WebGPU, which run the WebGL 2 fallback (ADR 0007). When quality and speed conflict, the user chose quality that adapts to the device, chosen automatically and overridable in the settings.

## Decision
We will ship four quality tiers (High, Medium, Low, Minimum), pick one automatically from the device's measured performance and capabilities, let the user override it in the settings panel, and hold every tier to the budget of 30 FPS on the reference phone and 60 FPS on desktop.

## Alternatives considered
- **Same quality everywhere** — realism first, but weak phones would stutter.
- **Simple graphics for everyone** — smooth everywhere, but wastes desktop GPUs.
- **Three tiers, with Low as the fallback** — the WebGL 2 fallback would force Low to be very bare for everyone.
- **Best effort without WebGPU** — rejected: the 30 FPS hold on the fallback too.

## Consequences
- Every visual feature declares what it does at each tier; the tier table lives in the SPEC and PRD.
- The Minimum tier exists to keep 30 FPS on the WebGL 2 fallback and on slow devices.
- The app renders on demand: when nothing moves, it does not redraw.
- Performance is verified by measurement on the reference phone before a phase closes, and by CPU/GPU throttling in Chrome during development.
- Automatic tier choice and any downgrade at runtime are technical choices tuned by measurement.
- A feature that cannot meet the budget at some tier is a defect, not an accepted regression.
