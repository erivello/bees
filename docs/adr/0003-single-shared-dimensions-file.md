# 0003. Keep all hive dimensions in a single shared file

- Status: Accepted
- Date: 2026-12-02
- Supersedes: —
- Superseded by: —

## Context
The hive must use real Dadant-Blatt measurements. The same numbers are needed in two languages: by the Blender scripts that build the models (ADR 0002) and by the TypeScript code that places frames, generates comb cells and positions bees. If each side kept its own copy, models and code would drift apart, and the user wants to adjust measurements to match their own hives in one place.

## Decision
We will keep every hive measurement in `shared/dimensions.json`, in millimetres, read by both the Blender scripts and the TypeScript code. No hive dimension is hard-coded anywhere else.

## Alternatives considered
- **Separate constants in Python and TypeScript** — two sources of truth that silently diverge.
- **Measurements baked only into the GLBs** — code would have to reverse-engineer them from geometry.

## Consequences
- Changing a measurement means editing one file, then regenerating the models.
- Reviews treat a hard-coded hive dimension as a defect.
- The file's schema is a shared contract; adding a field needs both readers updated.
- Domain tests can check derived values (cells per frame, frame spacing) against this file.
