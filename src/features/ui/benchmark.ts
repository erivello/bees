import { gsap } from 'gsap';
import { Vector3, type PerspectiveCamera } from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { WebGPURenderer } from 'three/webgpu';
import { t } from '../../core/i18n';
import { backendLabel, type RendererBackend } from '../../core/renderer';
import {
  BENCHMARK_PHASES,
  DESKTOP_BUDGET_FPS,
  frameStatistics,
  meetsBudget,
  PHONE_BUDGET_FPS,
  worstFrame,
  type BenchmarkPhase,
  type FrameActivity,
  type FrameSample,
  type FrameStatistics,
  type WorstFrame,
} from '../../domain/benchmark';
import { REMOVAL_ORDER } from '../../domain/hive-opening';
import type { QualityTier } from '../../domain/quality';
import type { FrameInspection } from '../frame/frame-inspection';
import type { HiveInspection } from '../hive/inspection';
import { qualityLabel } from './quality-label';

/** How long the benchmark orbits the camera before opening the hive. */
const ORBIT_DURATION_MS = 4000;
/** A slow but steady orbit, roughly a third of a turn per second. */
const ORBIT_RADIANS_PER_SECOND = Math.PI / 3;
/** The removable components the benchmark takes off and puts back. */
const COMPONENT_STEPS = REMOVAL_ORDER.length;
/** A component's lift animation lasts 0.6 s; this leaves a little slack. */
const STEP_INTERVAL_MS = 700;
const STEP_RETRY_MS = 100;
const MAX_STEP_FAILURES = 5;
/** Safety net so a failed step can never hang the benchmark for ever. */
const MAX_STEP_PHASE_MS = 20000;
/** How long a frame step rests after its animation, so it gathers real samples. */
const FRAME_REST_MS = 800;
/** Gaps longer than this are idle pauses, not slow frames, so they are ignored. */
const MAX_FRAME_GAP_MS = 1000;
const STATUS_INTERVAL_MS = 250;

const PHASE_LABEL_KEYS: Record<BenchmarkPhase, string> = {
  orbit: 'benchmark.phaseOrbit',
  open: 'benchmark.phaseOpen',
  extract: 'benchmark.phaseExtract',
  turn: 'benchmark.phaseTurn',
  rack: 'benchmark.phaseRack',
  putBack: 'benchmark.phasePutBack',
  close: 'benchmark.phaseClose',
};

const ACTIVITY_LABEL_KEYS: Record<FrameActivity, string> = {
  preparing: 'benchmark.activityPreparing',
  moving: 'benchmark.activityMoving',
  still: 'benchmark.activityStill',
};

const BUDGETS = [PHONE_BUDGET_FPS, DESKTOP_BUDGET_FPS] as const;
const BUDGET_LABEL_KEYS = ['benchmark.budget30', 'benchmark.budget60'] as const;
const Y_AXIS = new Vector3(0, 1, 0);

/** The scene pieces the scripted benchmark drives and reads. */
export interface BenchmarkContext {
  readonly renderer: WebGPURenderer;
  readonly backend: RendererBackend;
  readonly camera: PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly inspection: HiveInspection | null;
  readonly frameInspection: FrameInspection | null;
  readonly getTier: () => QualityTier;
}

export interface Benchmark {
  /** Whether the scripted sequence is still drawing frames. */
  readonly isRunning: boolean;
  /** Starts the sequence once the scene is loaded and precompiled. */
  attach(context: BenchmarkContext): void;
  /** Drives the camera and the hive before the frame is drawn. */
  beforeFrame(timestampMs: number): void;
  /** Marks the start and the end of the draw, to time it on its own. */
  beforeDraw(): void;
  afterDraw(): void;
  /** Records the drawn frame and its draw calls. */
  afterFrame(timestampMs: number): void;
}

function createCell(text: string, header = false): HTMLTableCellElement {
  const cell = document.createElement(header ? 'th' : 'td');
  cell.textContent = text;
  return cell;
}

function appendRow(table: HTMLTableElement, cells: readonly string[], header = false): void {
  const row = document.createElement('tr');
  for (const text of cells) {
    row.append(createCell(text, header));
  }
  table.append(row);
}

function formatFps(statistics: FrameStatistics): string {
  return statistics.frames === 0 ? '—' : statistics.averageFps.toFixed(1);
}

function formatLowFps(statistics: FrameStatistics): string {
  return statistics.frames === 0 ? '—' : statistics.onePercentLowFps.toFixed(1);
}

function formatWorstFrame(statistics: FrameStatistics): string {
  if (statistics.frames === 0) {
    return '—';
  }
  return `${statistics.worstFrameMs.toFixed(1)} ${t('benchmark.milliseconds')}`;
}

/** The cells that say when a phase's worst frame fell and where its time went. */
function worstFrameCells(worst: WorstFrame | null): string[] {
  if (worst === null) {
    return ['—', '—', '—', '—', '—'];
  }
  const { sample, waitMs, slowFrames } = worst;
  return [
    `${sample.atMs.toFixed(0)} ${t(ACTIVITY_LABEL_KEYS[sample.activity])}`,
    sample.codeMs.toFixed(1),
    sample.drawMs.toFixed(1),
    waitMs.toFixed(1),
    String(slowFrames),
  ];
}

function formatBudget(statistics: FrameStatistics, targetFps: number): string {
  return meetsBudget(statistics, targetFps) ? t('benchmark.pass') : t('benchmark.fail');
}

/**
 * Scripted performance benchmark opened with `?bench=1` (SPEC §12.1). It runs
 * the same sequence every time: orbit the camera, open the hive in inspection
 * order, close it again. Each drawn frame is timed; at the end the overlay
 * shows the average FPS, the 1% low, the worst frame, the backend, the tier,
 * the peak draw calls and whether each phase meets the 30 and 60 FPS budgets.
 * A second table says when each phase's worst frame fell and how its time splits
 * between our code, the draw and the wait for the GPU or the browser.
 * The scene still renders on demand once the sequence ends.
 */
export function createBenchmark(root: HTMLElement): Benchmark {
  const element = document.createElement('div');
  element.className = 'benchmark-overlay';
  // Nothing to show until the scene is loaded and the benchmark attaches.
  element.hidden = true;
  root.append(element);

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'benchmark-overlay__close';
  closeButton.textContent = '×';
  closeButton.setAttribute('aria-label', t('benchmark.close'));
  closeButton.title = t('benchmark.close');
  closeButton.addEventListener('click', () => {
    element.hidden = true;
  });

  function setContent(...children: Node[]): void {
    element.replaceChildren(closeButton, ...children);
  }

  const orbitOffset = new Vector3();
  const phaseResults = new Map<BenchmarkPhase, FrameStatistics>();
  const phaseWorstFrames = new Map<BenchmarkPhase, WorstFrame | null>();

  let context: BenchmarkContext | null = null;
  let running = false;
  let phase: BenchmarkPhase = 'orbit';
  let phaseStarted = 0;
  /** The drawn frame whose interval ends when the next one starts. */
  let openFrame: (Omit<FrameSample, 'durationMs'> & { readonly startedAt: number }) | null = null;
  /** When the current animation tick began, before GSAP moved anything. */
  let tickStarted = 0;
  let drawStarted = 0;
  let drawMs = 0;
  let lastBefore: number | null = null;
  let lastStatusUpdate = 0;
  let samples: FrameSample[] = [];
  let overallSamples: number[] = [];
  let stepsRemaining = 0;
  let stepFailures = 0;
  let nextStepAt = 0;
  let maxDrawCalls = 0;
  let originalAutoReset = true;
  /** Where a frame phase is in its small sequence of actions. */
  let frameStep: 'idle' | 'lift' | 'turn' | 'rack' | 'putBack' | 'giveUp' = 'idle';
  /** When the current frame step first found the scene at rest. */
  let frameRestStarted: number | null = null;

  const markTickStart = (): void => {
    tickStarted = performance.now();
  };

  function currentActivity(): FrameActivity {
    if (context?.frameInspection?.isPreparing) {
      return 'preparing';
    }
    const moving =
      phase === 'orbit' ||
      context?.inspection?.isAnimating === true ||
      context?.frameInspection?.isAnimating === true;
    return moving ? 'moving' : 'still';
  }

  function showRunning(): void {
    const heading = document.createElement('h2');
    heading.textContent = t('benchmark.title');

    const line = document.createElement('p');
    line.textContent = `${t('benchmark.running')}: ${t(PHASE_LABEL_KEYS[phase])}`;

    setContent(heading, line);
  }

  function showResults(overall: FrameStatistics): void {
    if (context === null) {
      return;
    }

    const heading = document.createElement('h2');
    heading.textContent = t('benchmark.title');

    const meta = document.createElement('p');
    meta.textContent = `${t('benchmark.backend')}: ${backendLabel(
      context.backend,
    )} · ${t('benchmark.tier')}: ${qualityLabel(context.getTier())} · ${t(
      'benchmark.drawCalls',
    )}: ${maxDrawCalls}`;

    const table = document.createElement('table');
    appendRow(
      table,
      [
        '',
        t('benchmark.averageFps'),
        t('benchmark.onePercentLow'),
        t('benchmark.worstFrame'),
        ...BUDGET_LABEL_KEYS.map((key) => t(key)),
      ],
      true,
    );

    for (const measuredPhase of BENCHMARK_PHASES) {
      const statistics = phaseResults.get(measuredPhase) ?? frameStatistics([]);
      appendRow(table, [
        t(PHASE_LABEL_KEYS[measuredPhase]),
        formatFps(statistics),
        formatLowFps(statistics),
        formatWorstFrame(statistics),
        ...BUDGETS.map((target) => formatBudget(statistics, target)),
      ]);
    }

    appendRow(table, [
      t('benchmark.overall'),
      formatFps(overall),
      formatLowFps(overall),
      formatWorstFrame(overall),
      ...BUDGETS.map((target) => formatBudget(overall, target)),
    ]);

    const worstHeading = document.createElement('h2');
    worstHeading.textContent = t('benchmark.worstTitle');

    const worstTable = document.createElement('table');
    appendRow(
      worstTable,
      [
        '',
        t('benchmark.moment'),
        t('benchmark.code'),
        t('benchmark.draw'),
        t('benchmark.wait'),
        t('benchmark.slowFrames'),
      ],
      true,
    );
    for (const measuredPhase of BENCHMARK_PHASES) {
      appendRow(worstTable, [
        t(PHASE_LABEL_KEYS[measuredPhase]),
        ...worstFrameCells(phaseWorstFrames.get(measuredPhase) ?? null),
      ]);
    }

    const hint = document.createElement('p');
    hint.textContent = t('benchmark.worstHint');

    const done = document.createElement('p');
    done.textContent = t('benchmark.done');

    setContent(heading, meta, table, worstHeading, worstTable, hint, done);
  }

  function beginPhase(next: BenchmarkPhase, timestampMs: number): void {
    phase = next;
    phaseStarted = timestampMs;
    openFrame = null;
    lastBefore = timestampMs;
    samples = [];
    stepFailures = 0;
    stepsRemaining = next === 'open' || next === 'close' ? COMPONENT_STEPS : 0;
    nextStepAt = 0;
    frameStep = 'idle';
    frameRestStarted = null;
    lastStatusUpdate = 0;
    showRunning();
  }

  function completePhase(): void {
    phaseResults.set(phase, frameStatistics(samples.map((sample) => sample.durationMs)));
    phaseWorstFrames.set(phase, worstFrame(samples));
  }

  /** Records the phase and moves on, finishing the benchmark after the last. */
  function advancePhase(timestampMs: number): void {
    completePhase();
    const index = BENCHMARK_PHASES.indexOf(phase);
    const next = BENCHMARK_PHASES[index + 1];
    if (next) {
      beginPhase(next, timestampMs);
    } else {
      finish();
    }
  }

  function orbit(deltaSeconds: number): void {
    if (context === null) {
      return;
    }
    const { camera, controls } = context;
    orbitOffset.copy(camera.position).sub(controls.target);
    orbitOffset.applyAxisAngle(Y_AXIS, ORBIT_RADIANS_PER_SECOND * deltaSeconds);
    camera.position.copy(controls.target).add(orbitOffset);
    camera.lookAt(controls.target);
  }

  function driveSteps(timestampMs: number): void {
    if (context?.inspection == null || stepsRemaining <= 0 || timestampMs < nextStepAt) {
      return;
    }
    if (context.inspection.isAnimating) {
      return;
    }

    const started =
      phase === 'open' ? context.inspection.removeNext() : context.inspection.returnNext();

    if (started) {
      stepsRemaining -= 1;
      stepFailures = 0;
      nextStepAt = timestampMs + STEP_INTERVAL_MS;
      return;
    }

    stepFailures += 1;
    nextStepAt = timestampMs + STEP_RETRY_MS;
    if (stepFailures >= MAX_STEP_FAILURES) {
      stepsRemaining = 0;
    }
  }

  /** A frame action failed; retry a few times before abandoning the phase. */
  function retryFrameAction(timestampMs: number): void {
    stepFailures += 1;
    nextStepAt = timestampMs + STEP_RETRY_MS;
    if (stepFailures >= MAX_STEP_FAILURES) {
      frameStep = 'giveUp';
    }
  }

  /** How long the current frame step has been observed at rest. */
  function restElapsed(timestampMs: number): number {
    frameRestStarted ??= timestampMs;
    return timestampMs - frameRestStarted;
  }

  /**
   * Drives the frame steps in order: lift a frame (extraction), turn it over,
   * hang it on the rack and finally take it back and put it in its slot. Returns
   * true when the phase has gathered its resting samples and can be recorded.
   */
  function driveFramePhase(timestampMs: number): boolean {
    const inspection = context?.frameInspection;
    if (inspection === null || inspection === undefined) {
      return true;
    }
    if (frameStep === 'giveUp') {
      return true;
    }
    if (timestampMs < nextStepAt) {
      return false;
    }

    const animating = inspection.isAnimating;

    switch (phase) {
      case 'extract': {
        if (frameStep === 'idle') {
          if (inspection.liftNextFrame()) {
            frameStep = 'lift';
            frameRestStarted = null;
            stepFailures = 0;
            nextStepAt = 0;
          } else {
            retryFrameAction(timestampMs);
          }
          return false;
        }
        return !animating && restElapsed(timestampMs) >= FRAME_REST_MS;
      }

      case 'turn': {
        if (frameStep === 'idle') {
          if (inspection.turnFrame()) {
            frameStep = 'turn';
            frameRestStarted = null;
            stepFailures = 0;
            nextStepAt = 0;
          } else {
            retryFrameAction(timestampMs);
          }
          return false;
        }
        return !animating && restElapsed(timestampMs) >= FRAME_REST_MS;
      }

      case 'rack': {
        if (frameStep === 'idle') {
          if (inspection.hangFrame()) {
            frameStep = 'rack';
            frameRestStarted = null;
            stepFailures = 0;
            nextStepAt = 0;
          } else {
            retryFrameAction(timestampMs);
          }
          return false;
        }
        return !animating && !inspection.isHeld && restElapsed(timestampMs) >= FRAME_REST_MS;
      }

      case 'putBack': {
        if (frameStep === 'idle') {
          // Take the racked frame back into the hand, then lower it into its
          // own slot; together these are the "putting back" step.
          if (inspection.liftNextFrame()) {
            frameStep = 'lift';
            frameRestStarted = null;
            stepFailures = 0;
            nextStepAt = 0;
          } else {
            retryFrameAction(timestampMs);
          }
          return false;
        }
        if (frameStep === 'lift') {
          if (animating || !inspection.isHeld) {
            return false;
          }
          if (inspection.putBackFrame()) {
            frameStep = 'putBack';
            frameRestStarted = null;
            nextStepAt = 0;
          } else {
            retryFrameAction(timestampMs);
          }
          return false;
        }
        return !animating && !inspection.isHeld && restElapsed(timestampMs) >= FRAME_REST_MS;
      }

      default:
        return true;
    }
  }

  function finish(): void {
    const overall = frameStatistics(overallSamples);
    running = false;
    gsap.ticker.remove(markTickStart);
    if (context !== null) {
      context.renderer.info.autoReset = originalAutoReset;
      console.info('[bees] Benchmark', {
        backend: context.backend,
        tier: context.getTier(),
        drawCalls: maxDrawCalls,
        phases: Object.fromEntries(phaseResults),
        worstFrames: Object.fromEntries(phaseWorstFrames),
        overall,
      });
    }
    showResults(overall);
  }

  function advance(timestampMs: number): void {
    if (context === null) {
      return;
    }

    if (phase === 'orbit') {
      orbit(Math.min(Math.max((timestampMs - (lastBefore ?? timestampMs)) / 1000, 0), 0.25));
      lastBefore = timestampMs;
      if (timestampMs - phaseStarted >= ORBIT_DURATION_MS) {
        advancePhase(timestampMs);
      }
      return;
    }

    const timedOut = timestampMs - phaseStarted >= MAX_STEP_PHASE_MS;

    if (phase === 'open' || phase === 'close') {
      driveSteps(timestampMs);
      const missingSteps = stepsRemaining === 0 && !(context.inspection?.isAnimating ?? false);
      if (missingSteps || timedOut) {
        advancePhase(timestampMs);
      }
      return;
    }

    if (driveFramePhase(timestampMs) || timedOut) {
      advancePhase(timestampMs);
    }
  }

  return {
    get isRunning(): boolean {
      return running;
    },

    attach(next: BenchmarkContext): void {
      context = next;
      element.hidden = false;

      if (next.inspection === null || next.frameInspection === null) {
        const error = document.createElement('p');
        error.textContent = t('scene.error');
        setContent(error);
        return;
      }

      originalAutoReset = next.renderer.info.autoReset;
      next.renderer.info.autoReset = false;
      overallSamples = [];
      samples = [];
      phaseResults.clear();
      phaseWorstFrames.clear();
      maxDrawCalls = 0;
      running = true;
      // First in the ticker, so the tweens GSAP runs before our loop are timed too.
      gsap.ticker.add(markTickStart, false, true);
      phaseStarted = 0;
      lastBefore = null;
      beginPhase('orbit', 0);
    },

    beforeFrame(timestampMs: number): void {
      if (!running || context === null) {
        return;
      }

      if (phaseStarted === 0) {
        phaseStarted = timestampMs;
        lastBefore = timestampMs;
      }

      context.renderer.info.reset();
      advance(timestampMs);

      if (running && timestampMs - lastStatusUpdate >= STATUS_INTERVAL_MS) {
        lastStatusUpdate = timestampMs;
        showRunning();
      }
    },

    beforeDraw(): void {
      drawStarted = performance.now();
    },

    afterDraw(): void {
      drawMs = performance.now() - drawStarted;
    },

    afterFrame(timestampMs: number): void {
      if (!running || context === null) {
        return;
      }

      if (openFrame !== null) {
        const { startedAt, ...frame } = openFrame;
        const durationMs = timestampMs - startedAt;
        if (durationMs > 0 && durationMs <= MAX_FRAME_GAP_MS) {
          // This tick's tweens ran before the frame began, so they belong to
          // the interval that ends here.
          const tweensMs = Math.max(0, timestampMs - Math.max(tickStarted, startedAt));
          samples.push({ ...frame, codeMs: frame.codeMs + tweensMs, durationMs });
          overallSamples.push(durationMs);
        }
      }
      openFrame = {
        startedAt: timestampMs,
        atMs: timestampMs - phaseStarted,
        codeMs: Math.max(0, performance.now() - timestampMs - drawMs),
        drawMs,
        activity: currentActivity(),
      };

      maxDrawCalls = Math.max(maxDrawCalls, context.renderer.info.render.drawCalls);
    },
  };
}
