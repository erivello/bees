import { ACESFilmicToneMapping, SRGBColorSpace, WebGPURenderer } from 'three/webgpu';

export type RendererBackend = 'webgpu' | 'webgl';

export interface SceneRenderer {
  renderer: WebGPURenderer;
  backend: RendererBackend;
}

/** Whether the URL explicitly asks for the WebGL 2 fallback, e.g. `?renderer=webgl`. */
export function isWebGLForced(search: string): boolean {
  return new URLSearchParams(search).get('renderer')?.toLowerCase() === 'webgl';
}

/** Human-readable name of the active backend, for the console and debug tools. */
export function backendLabel(backend: RendererBackend): string {
  return backend === 'webgpu' ? 'WebGPU' : 'WebGL 2';
}

function detectBackend(renderer: WebGPURenderer): RendererBackend {
  const backend = renderer.backend as unknown as { isWebGPUBackend?: boolean };
  return backend.isWebGPUBackend === true ? 'webgpu' : 'webgl';
}

/**
 * Creates the WebGPU renderer, which falls back to its WebGL 2 backend when
 * WebGPU is unavailable or the fallback is forced with `?renderer=webgl`.
 * The renderer initialises asynchronously, so callers must await this function
 * before using the renderer or building the scene.
 */
export async function createRenderer(canvas: HTMLCanvasElement): Promise<SceneRenderer> {
  const renderer = new WebGPURenderer({
    canvas,
    antialias: true,
    forceWebGL: isWebGLForced(window.location.search),
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;

  await renderer.init();

  return { renderer, backend: detectBackend(renderer) };
}
