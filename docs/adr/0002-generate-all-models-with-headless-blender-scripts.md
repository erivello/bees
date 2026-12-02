# 0002. Generate all 3D models with headless Blender scripts and commit the GLBs

- Status: Accepted
- Date: 2026-12-02
- Supersedes: —
- Superseded by: —

## Context
The simulator needs realistic models: hive components, frames, worker, drone and queen bees, tools, gloved hands and apiary elements. Nobody on the project models by hand, and the user wants realism above what procedural Three.js geometry can give. Models must be reproducible so agents can change them through code review like any other source.

## Decision
We will generate every 3D model with Python scripts in `blender/`, run headless (`blender -b -P`) through an npm command, and export them as GLB to `public/models/`. The generated GLBs are committed to the repository. Comb cell contents are not part of the models: code generates them.

## Alternatives considered
- **Hand-modelled Blender files** — needs a modeller and is not reproducible from review.
- **Free or paid model libraries** — inconsistent style, licensing to track, no control over node names and scale.
- **Procedural geometry in TypeScript only** — fast to iterate, but less realistic bees and materials.
- **Generating GLBs in CI** — avoids binaries in git but makes every build depend on Blender.

## Consequences
- Blender is needed only to regenerate models (`brew install --cask blender`); builds and CI do not need it.
- GLBs must never be edited by hand. A script change ships with its regenerated GLBs in the same PR.
- Node names, units (metres) and axis (Y up) are a contract between the scripts and the code and must stay stable and documented.
- Binary files grow the repository; keep them compressed and reasonably sized.
