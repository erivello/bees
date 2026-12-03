# 0008. Drive all scene animations with GSAP

- Status: Accepted
- Date: 2026-12-03
- Supersedes: —
- Superseded by: —

## Context
The simulator animates many things: lifting and returning hive components in inspection order, the sliding tray, camera moves, and soon frames lifted from the box and handed to the beekeeper. Today each feature runs its own hand-written easing and timing in the render loop. The user wants a state-of-the-art result and chose GSAP from the start, as the common base for every animation, rather than adding it later. GSAP has been free for all uses, plugins included, since April 2025.

## Decision
We will drive every scene animation (hive components, tray, frames, camera and UI transitions) with GSAP tweens and timelines, including the animations that already exist.

## Alternatives considered
- **Add GSAP only when complex camera sequences are needed** — fewer dependencies now, but two animation styles in the codebase.
- **Keep hand-written tweens** — no dependency, but every feature reimplements easing, reversal and sequencing.

## Consequences
- The existing inspection and tray animations are ported to GSAP.
- Animations must be interruptible and reversible (for example, a tray reversing mid-slide) through GSAP, not ad-hoc state.
- GSAP's ticker and the render loop must stay in step; rendering on demand (ADR 0010) must keep rendering while a tween is active.
- Animation durations and easings stay technical choices; reviews treat new hand-written tween code as a defect.
- Unit tests of animated features control GSAP time instead of advancing a custom clock.
