# 0004. Derive colony state and comb contents deterministically from month and weather

- Status: Accepted
- Date: 2026-12-02
- Supersedes: —
- Superseded by: —

## Context
The comb must look realistic: eggs, larvae, capped worker and drone brood, pollen, nectar, capped honey and queen cells, in the typical layout. The user wants the colony to change with the season (expanding brood in spring, full super in summer, winter cluster) and picks month and weather manually. The simulator is educational, so the same choice should always show the same hive. A day-by-day simulation that reacts to the user's actions was explicitly left out.

## Decision
We will compute colony state (population, brood, stores, queen cells, cluster) and the contents of every cell with pure, deterministic functions in `src/domain/`, from month, weather and a fixed seed. Rendering reads this state and never decides contents itself.

## Alternatives considered
- **Day-by-day simulation driven by user actions** — out of scope; much harder to test and to explain.
- **Hand-authored comb textures** — not realistic up close, and cannot follow the season.
- **Random layout on each load** — the same month would show a different hive every time.

## Consequences
- Domain logic is unit-tested without Three.js (brood in the centre, no brood in supers, same seed gives the same comb).
- Bee counts and placement also come from this state.
- Adding swarming, disease or harvest later would need a new decision on state over time.
