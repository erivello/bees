# 0005. Render cells and bees with instancing and levels of detail

- Status: Accepted
- Date: 2026-12-02
- Supersedes: —
- Superseded by: —

## Context
A Dadant brood frame holds thousands of cells per side, and a colony has thousands of bees. The user chose to show thousands of bees with levels of detail rather than a few hundred or tens of thousands, and the simulator must also run on mobile GPUs (ADR 0001). One mesh per cell or per bee would exceed draw-call and memory budgets by orders of magnitude.

## Decision
We will draw repeated objects (cells, cappings, eggs, larvae, bees) with instancing (InstancedMesh or instanced shaders). Bees and comb use levels of detail: full models on the frame being held and inspected, simplified instanced versions elsewhere.

## Alternatives considered
- **Separate meshes per object** — simple, but unusable at this count, especially on mobile.
- **Only a few hundred detailed bees** — the colony would look unrealistically weak.
- **Tens of thousands of bees with GPU compute** — real density, but too heavy for mobile.

## Consequences
- Picking a cell or bee for identification must work through instance IDs.
- Bee animation (walking, wings, legs) must run per instance, likely in shaders.
- Level-of-detail thresholds and performance budgets are technical choices tuned by measurement.
- Reviews treat per-object meshes for repeated items as a defect.
