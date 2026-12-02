# 0001. Build with plain Three.js, TypeScript and Vite for desktop and mobile browsers

- Status: Accepted
- Date: 2026-12-02
- Supersedes: —
- Superseded by: —

## Context
Bees is an educational 3D simulator: a beekeeper opens a realistic Dadant-Blatt hive and inspects frames, comb, bees and the queen. It must run in desktop browsers and on mobile phones and tablets, and draw thousands of bees and cells with full control over performance. The user chose the rendering stack and the target platforms during the requirements session.

## Decision
We will build Bees with plain Three.js, TypeScript and Vite, as a browser application for desktop and mobile/tablet. Pure domain logic lives in `src/domain/` without Three.js dependencies.

## Alternatives considered
- **React Three Fiber** — convenient for UI and state, but adds overhead and a layer between the code and the instancing and shaders we need to control directly.
- **Three.js with plain JavaScript** — loses type safety across a codebase shared by several agents.
- **WebXR / VR** — natural for handling frames, but excluded from scope and too costly for performance.

## Consequences
- Agents work directly with Three.js APIs (InstancedMesh, shaders, loaders) without a framework abstraction.
- UI overlays (season selector, identification card) are built without React, so they stay small.
- Every feature must stay usable on mobile GPUs and with touch input.
- Adding VR later needs its own decision.
