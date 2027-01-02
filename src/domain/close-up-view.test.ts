import { describe, expect, it } from 'vitest';
import {
  cameraScale,
  moveCloseUp,
  ZOOM_MAX_SCALE,
  ZOOM_MIN_SCALE,
  type CloseUpView,
  type FrameExtent,
} from './close-up-view';
import type { Point3 } from './dimensions';
import { mulberry32 } from './random';

const EXTENT: FrameExtent = {
  halfHeight: 0.15,
  halfWidth: 0.2175,
  faceDepth: 0.0125,
  keepOut: { x: 0.09, y: 0.21, z: 0.3 },
};
const OFFSET: Point3 = { x: 0.65, y: 0.05, z: 0.08 };
const CENTRED: CloseUpView = { centre: { y: 0, z: 0 }, zoom: 1 };

/** The turn of a held frame, in radians: tipped about `z`, then about `x`, then yawed. */
interface Turn {
  readonly yaw: number;
  readonly tip: number;
  readonly roll: number;
}

/** A world vector in the axes of a turned frame: the turn undone, last step first. */
function inFrame({ x, y, z }: Point3, { yaw, tip, roll }: Turn): Point3 {
  const unturn = (a: number, b: number, angle: number): [number, number] => [
    a * Math.cos(angle) + b * Math.sin(angle),
    b * Math.cos(angle) - a * Math.sin(angle),
  ];
  const [z1, x1] = unturn(z, x, yaw);
  const [y2, z2] = unturn(y, z1, tip);
  const [x3, y3] = unturn(x1, y2, roll);
  return { x: x3, y: y3, z: z2 };
}

/** A ray in the world that leaves the camera `right` and `up` of its axis. */
function screenRay(right: number, up: number): Point3 {
  const length = Math.hypot(OFFSET.x, OFFSET.y, OFFSET.z);
  const forward = { x: -OFFSET.x / length, y: -OFFSET.y / length, z: -OFFSET.z / length };
  const level = Math.hypot(forward.x, forward.z);
  const across = { x: -forward.z / level, y: 0, z: forward.x / level };
  const above = {
    x: across.y * forward.z - across.z * forward.y,
    y: across.z * forward.x - across.x * forward.z,
    z: across.x * forward.y - across.y * forward.x,
  };
  return {
    x: forward.x + across.x * right + above.x * up,
    y: forward.y + across.y * right + above.y * up,
    z: forward.z + across.z * right + above.z * up,
  };
}

/** One step on a turned frame, as the renderer asks for it. */
function step(
  view: CloseUpView,
  turn: Turn,
  from: Point3,
  to: Point3,
  zoom = view.zoom,
): CloseUpView {
  return moveCloseUp(
    view,
    {
      cameraOffset: inFrame(OFFSET, turn),
      from: inFrame(from, turn),
      to: inFrame(to, turn),
      zoom,
    },
    EXTENT,
  );
}

/** Where the camera stands, in the frame's axes. */
function cameraOf(view: CloseUpView, turn: Turn): Point3 {
  const offset = inFrame(OFFSET, turn);
  const scale = cameraScale(view, offset, EXTENT);
  return {
    x: offset.x * scale,
    y: view.centre.y + offset.y * scale,
    z: view.centre.z + offset.z * scale,
  };
}

/** Where a ray meets the comb face turned to the camera, in the frame's axes. */
function combUnder(view: CloseUpView, turn: Turn, ray: Point3): Point3 {
  const camera = cameraOf(view, turn);
  const direction = inFrame(ray, turn);
  const reach = (Math.sign(camera.x) * EXTENT.faceDepth - camera.x) / direction.x;
  return {
    x: camera.x + direction.x * reach,
    y: camera.y + direction.y * reach,
    z: camera.z + direction.z * reach,
  };
}

const AS_LIFTED: Turn = { yaw: 0, tip: 0, roll: 0 };
const TURNS: [string, Turn][] = [
  ['as lifted', AS_LIFTED],
  ['turned over', { yaw: Math.PI, tip: 0, roll: 0 }],
  ['turned and tipped', { yaw: 0.7, tip: 0.3, roll: -0.4 }],
  ['upside down', { yaw: 0.3, tip: Math.PI, roll: 0 }],
];

/** Every direction a frame can be turned in, 15 degrees apart. */
function allTurns(random: () => number): Turn[] {
  const turns: Turn[] = [];
  for (let yaw = 0; yaw < 360; yaw += 15) {
    for (let tip = 0; tip < 360; tip += 15) {
      turns.push({
        yaw: (yaw * Math.PI) / 180,
        tip: (tip * Math.PI) / 180,
        roll: (random() - 0.5) * 2,
      });
    }
  }
  return turns;
}

describe('the close-up view of the held frame (SPEC §6.3)', () => {
  for (const [name, turn] of TURNS) {
    it(`keeps the comb under the pointer on a frame ${name}`, () => {
      const from = screenRay(0.1, -0.05);
      const to = screenRay(0.14, -0.02);
      for (const zoom of [1, 0.7, 1.3]) {
        const next = step(CENTRED, turn, from, to, zoom);
        expect(next.zoom).toBe(zoom);
        const before = combUnder(CENTRED, turn, from);
        const after = combUnder(next, turn, to);
        expect(after.y).toBeCloseTo(before.y, 9);
        expect(after.z).toBeCloseTo(before.z, 9);
      }
    });
  }

  it('stops at the zoom limits', () => {
    const ray = screenRay(0, 0);
    expect(step(CENTRED, AS_LIFTED, ray, ray, 0.01).zoom).toBe(ZOOM_MIN_SCALE);
    expect(step(CENTRED, AS_LIFTED, ray, ray, 50).zoom).toBe(ZOOM_MAX_SCALE);
  });

  it('moves an edge-on frame along its height and never throws it sideways', () => {
    // The yaw that points the frame's `z` axis straight at the camera.
    const edgeOn: Turn = { yaw: Math.atan2(OFFSET.x, OFFSET.z), tip: 0, roll: 0 };
    const next = step(CENTRED, edgeOn, screenRay(0, 0), screenRay(0.05, -0.1));
    expect(next.centre.y).toBeGreaterThan(0.05);
    expect(Math.abs(next.centre.z)).toBeLessThan(0.02);
  });

  it('keeps the chosen distance while the camera is clear of the frame', () => {
    for (const zoom of [ZOOM_MIN_SCALE, 1, ZOOM_MAX_SCALE]) {
      const view = { centre: { y: 0.1, z: -0.2 }, zoom };
      expect(cameraScale(view, OFFSET, EXTENT)).toBe(zoom);
    }
  });

  it('keeps the middle of the view on the frame and the camera out of it, for any pan, zoom and rotation', () => {
    const random = mulberry32(100);
    const spread = (size: number): number => (random() - 0.5) * 2 * size;
    const { keepOut } = EXTENT;

    let view = CENTRED;
    let offFrame = 0;
    let cameraInside = 0;
    for (const turn of allTurns(random)) {
      for (let index = 0; index < 10; index += 1) {
        const from = screenRay(spread(0.6), spread(0.42));
        const to = screenRay(spread(0.6), spread(0.42));
        view = step(view, turn, from, to, view.zoom * (0.5 + random()));
        const { y, z } = view.centre;
        // Written so that a NaN counts as a failure too.
        const on = Math.abs(y) <= EXTENT.halfHeight && Math.abs(z) <= EXTENT.halfWidth;
        if (!on) offFrame += 1;
        const camera = cameraOf(view, turn);
        const clear =
          Math.abs(camera.x) >= keepOut.x - 1e-9 ||
          Math.abs(camera.y) >= keepOut.y - 1e-9 ||
          Math.abs(camera.z) >= keepOut.z - 1e-9;
        if (!clear) cameraInside += 1;
      }
    }
    expect(offFrame).toBe(0);
    expect(cameraInside).toBe(0);
  });
});
