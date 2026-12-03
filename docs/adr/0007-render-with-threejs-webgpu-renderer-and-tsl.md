# 0007. Render with the three.js WebGPU renderer and TSL shaders

- Status: Accepted
- Date: 2026-12-03
- Supersedes: —
- Superseded by: —

## Context
The user wants a state-of-the-art 3D simulator. The app currently uses three.js `WebGLRenderer` (ADR 0001). Three.js also ships `WebGPURenderer`, which runs on WebGPU and falls back automatically to a WebGL 2 backend when WebGPU is missing. Its shaders and post-processing are written in TSL (Three Shading Language); `ShaderMaterial`, `RawShaderMaterial` and `onBeforeCompile` do not work with it. Research on 2026-12-03 found WebGPU on by default in desktop Chrome/Edge, Safari 26 and Chrome on Android 12+ with Qualcomm or ARM GPUs, but not on about a quarter of Android devices or on Firefox for Linux and Android. It also found community reports that `WebGPURenderer` costs more CPU per object than `WebGLRenderer`, has a slower first frame, and that its WebGL fallback can be several times slower. The user weighed these risks and chose WebGPU now, before phase 2, so cells, bees and effects are written once in TSL.

## Decision
We will render Bees with three.js `WebGPURenderer` and write every custom shader, material and post-processing effect as TSL node code, relying on its automatic WebGL 2 fallback where WebGPU is unavailable.

## Alternatives considered
- **Stay on `WebGLRenderer` and revisit later** — fastest and most stable on mid-range Android today, but every shader written now would have to be ported to TSL later.
- **Show a "not supported" message without WebGPU** — rejected: the simulator must run on devices without WebGPU too (ADR 0010).

## Consequences
- ADR 0001 still holds: this is plain three.js, imported from `three/webgpu` and `three/tsl`.
- Custom GLSL, `ShaderMaterial` and `onBeforeCompile` are not allowed; reviews treat them as a defect.
- Post-processing uses three.js `RenderPipeline`/`PostProcessing` with TSL pass nodes, not `EffectComposer`.
- The renderer initialises asynchronously; shaders are pre-compiled at start-up (`compileAsync`) to hide first-frame cost.
- Per-object CPU cost makes instancing and batching (ADR 0005) even more important; draw calls are a budgeted resource.
- The WebGL 2 fallback must still meet the performance budget at the Minimum tier (ADR 0010).
- Libraries tied to `WebGLRenderer` (e.g. some Gaussian-splat or post-processing packages) cannot be used.
