import { Vector3, type Material, type PerspectiveCamera, type Scene } from 'three';
import { RenderPipeline, type Node, type WebGPURenderer } from 'three/webgpu';
import {
  context,
  float,
  mix,
  mrt,
  normalView,
  output,
  pass,
  renderOutput,
  screenUV,
  step,
  uniform,
  vec4,
  velocity,
} from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { focusDistanceAlongView } from '../../domain/focus';
import { hasPostProcessing, qualitySettings, type QualityTier } from '../../domain/quality';
import { skipsScreenSpaceAO } from './screen-space-ao';

/** Frames the temporal antialiaser may accumulate after a change (ADR 0010). */
const TRAA_SETTLE_FRAMES = 8;
const GTAO_SAMPLE_COUNT = 16;
const GTAO_RADIUS = 0.1;
const GTAO_RESOLUTION_SCALE = 0.5;
const DOF_FOCAL_LENGTH = 0.45;
const DOF_BOKEH_SCALE = 2.5;
const BLOOM_STRENGTH = 0.2;
const BLOOM_RADIUS = 0.3;
const BLOOM_THRESHOLD = 1;
/**
 * Normalised depth of the procedurally drawn sky: it sits past the far plane,
 * so anything at or beyond this is background and must not feed the bloom
 * (see `buildHigh`).
 */
const SKY_DEPTH = 0.9999;

/** Anything a rebuilt effect chain must free before the next tier replaces it. */
interface DisposableNode {
  dispose?: () => void;
}

interface PassNodeLike extends DisposableNode {
  compileAsync(renderer: WebGPURenderer): Promise<void>;
}

interface EffectChain {
  readonly disposables: DisposableNode[];
  readonly passes: PassNodeLike[];
  readonly temporal: boolean;
}

export interface QualityEffects {
  /** Rebuilds the effect chain for a tier without reloading the page. */
  setTier(tier: QualityTier): void;
  /** The world-space point the depth of field focuses on, or null to switch it off. */
  setFocusPoint(point: Vector3 | null): void;
  /** Precompiles the scene for the active tiers' passes, when there is one. */
  compileAsync(): Promise<void>;
  /** Extra frames the active effects need to settle after a change. */
  settleFrames(): number;
  /** Draws a frame through the effects, or straight to the canvas when there are none. */
  render(): void;
  dispose(): void;
}

/**
 * The Medium and High tier effects as TSL nodes on a three.js `RenderPipeline`
 * (ADR 0007): soft shadows are set on the renderer, Medium adds FXAA, and High
 * adds GTAO, TRAA, depth of field and a subtle bloom. The chain is rebuilt when
 * the tier changes, so switching tiers never reloads the page.
 */
export function createQualityEffects(
  renderer: WebGPURenderer,
  scene: Scene,
  camera: PerspectiveCamera,
): QualityEffects {
  const pipeline = new RenderPipeline(renderer);
  // A neutral output used while the tier has no post-processing, so the old
  // chain can be freed without leaving the pipeline pointing at it.
  const disabledOutput = vec4(0, 0, 1, 1);
  const focusDistance = uniform(1);
  const dofAmount = uniform(0);
  const viewDirection = new Vector3();

  let tier: QualityTier | null = null;
  let chain: EffectChain | null = null;
  let focusPoint: Vector3 | null = null;

  function disposeNode(node: DisposableNode): void {
    node.dispose?.();
  }

  function disposeChain(): void {
    if (chain === null) {
      return;
    }
    pipeline.outputNode = disabledOutput;
    pipeline.needsUpdate = true;
    for (const disposable of chain.disposables) {
      disposeNode(disposable);
    }
    chain = null;
  }

  function buildMedium(): EffectChain {
    const scenePass = pass(scene, camera, { samples: 0 });
    const antialiased = fxaa(renderOutput(scenePass.getTextureNode()));

    pipeline.outputColorTransform = false;
    pipeline.outputNode = antialiased;
    pipeline.needsUpdate = true;

    return {
      disposables: [scenePass, antialiased],
      passes: [scenePass],
      temporal: false,
    };
  }

  function buildHigh(): EffectChain {
    // Normals, depth and velocity in a prepass, because GTAO reads them and
    // TRAA needs motion vectors; the beauty pass then applies the AO.
    const prePass = pass(scene, camera, { samples: 0 });
    prePass.setMRT(
      mrt({
        output,
        normal: normalView,
        velocity,
      }),
    );
    const prePassDepth = prePass.getTextureNode('depth');
    const prePassNormal = prePass.getTextureNode('normal');
    const prePassVelocity = prePass.getTextureNode('velocity');

    const aoPass = ao(prePassDepth, prePassNormal, camera);
    aoPass.samples.value = GTAO_SAMPLE_COUNT;
    aoPass.radius.value = GTAO_RADIUS;
    aoPass.resolutionScale = GTAO_RESOLUTION_SCALE;
    aoPass.useTemporalFiltering = true;

    const scenePass = pass(scene, camera, { samples: 0 });
    // Like three's `builtinAOContext`, but materials marked with
    // `skipScreenSpaceAO` (the comb) keep their indirect light.
    const aoValue = aoPass.getTextureNode().sample(screenUV).r;
    scenePass.contextNode = context({
      getAO: (inputNode: Node<'float'> | null, { material }: { material: Material }) => {
        if (skipsScreenSpaceAO(material)) {
          return inputNode;
        }
        return inputNode !== null ? inputNode.mul(aoValue) : aoValue;
      },
    });

    const temporalPass = traa(scenePass, prePassDepth, prePassVelocity, camera);
    const focused = dof(
      temporalPass,
      scenePass.getViewZNode(),
      focusDistance,
      DOF_FOCAL_LENGTH,
      DOF_BOKEH_SCALE,
    );
    // Zero when nothing is lifted, so depth of field is off with the hive closed.
    const withFocus = mix(
      temporalPass,
      focused as unknown as Node<'vec4'>,
      dofAmount,
    ) as unknown as Node<'vec4'>;

    // The procedural sky is far brighter than the bloom threshold. Without a
    // mask its blue glow bleeds over anything silhouetted against it (the held
    // comb goes blue at High). Feed the bloom only the pixels on real geometry,
    // dropping the far-plane sky from the high pass with the scene depth.
    const skyDistance = prePassDepth.sample(screenUV).r;
    const foreground = float(1).sub(step(SKY_DEPTH, skyDistance));
    const bloomPass = bloom(
      withFocus.mul(foreground),
      BLOOM_STRENGTH,
      BLOOM_RADIUS,
      BLOOM_THRESHOLD,
    );

    pipeline.outputColorTransform = true;
    pipeline.outputNode = withFocus.add(bloomPass);
    pipeline.needsUpdate = true;

    return {
      disposables: [prePass, aoPass, scenePass, temporalPass, focused, bloomPass],
      passes: [prePass, scenePass],
      temporal: true,
    };
  }

  function updateFocus(): void {
    if (focusPoint === null) {
      dofAmount.value = 0;
      return;
    }

    camera.updateMatrixWorld();
    camera.getWorldDirection(viewDirection);
    focusDistance.value = Math.max(
      camera.near,
      focusDistanceAlongView(camera.position, viewDirection, focusPoint),
    );
    dofAmount.value = 1;
  }

  return {
    setTier(next: QualityTier): void {
      if (next === tier) {
        return;
      }

      tier = next;
      disposeChain();

      const settings = qualitySettings(next);
      if (!hasPostProcessing(settings)) {
        return;
      }

      chain = settings.antialiasing === 'temporal' ? buildHigh() : buildMedium();
      updateFocus();
    },

    setFocusPoint(point: Vector3 | null): void {
      focusPoint = point;
    },

    async compileAsync(): Promise<void> {
      if (chain === null) {
        await renderer.compileAsync(scene, camera);
        return;
      }
      for (const passNode of chain.passes) {
        await passNode.compileAsync(renderer);
      }
    },

    settleFrames(): number {
      return chain?.temporal === true ? TRAA_SETTLE_FRAMES : 0;
    },

    render(): void {
      updateFocus();
      if (chain === null) {
        renderer.render(scene, camera);
      } else {
        pipeline.render();
      }
    },

    dispose(): void {
      disposeChain();
      pipeline.dispose();
    },
  };
}
