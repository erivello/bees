import { describe, expect, it } from 'vitest';
import { Euler, Quaternion, Vector3 } from 'three';
import {
  moveCloseUp,
  ZOOM_MAX_SCALE,
  ZOOM_MIN_SCALE,
  type CloseUpView,
  type FrameExtent,
} from './close-up-view';
import { mulberry32 } from './random';

const EXTENT: FrameExtent = { halfHeight: 0.15, halfWidth: 0.2175, faceDepth: 0.0125 };
const OFFSET = new Vector3(0.65, 0.05, 0.08);
const CENTRED: CloseUpView = { centre: { y: 0, z: 0 }, zoom: 1 };

/** A ray in the world that leaves the camera `right` and `up` of its axis. */
function screenRay(right: number, up: number): Vector3 {
  const forward = OFFSET.clone().negate().normalize();
  const across = forward
    .clone()
    .cross(new Vector3(0, 1, 0))
    .normalize();
  const above = across.clone().cross(forward);
  return forward.addScaledVector(across, right).addScaledVector(above, up);
}

/** One step on a frame turned by `rotation`, as the renderer asks for it. */
function step(
  view: CloseUpView,
  rotation: Quaternion,
  from: Vector3,
  to: Vector3,
  zoom = view.zoom,
): CloseUpView {
  const toFrame = rotation.clone().invert();
  return moveCloseUp(
    view,
    {
      cameraOffset: OFFSET.clone().applyQuaternion(toFrame),
      from: from.clone().applyQuaternion(toFrame),
      to: to.clone().applyQuaternion(toFrame),
      zoom,
    },
    EXTENT,
  );
}

/** Where a ray meets the comb face turned to the camera, in the frame's axes. */
function combUnder(view: CloseUpView, rotation: Quaternion, ray: Vector3): Vector3 {
  const toFrame = rotation.clone().invert();
  const offset = OFFSET.clone().applyQuaternion(toFrame);
  const camera = new Vector3(0, view.centre.y, view.centre.z).addScaledVector(offset, view.zoom);
  const direction = ray.clone().applyQuaternion(toFrame);
  const surface = Math.sign(offset.x) * EXTENT.faceDepth;
  return camera.addScaledVector(direction, (surface - camera.x) / direction.x);
}

const ROTATIONS: [string, Quaternion][] = [
  ['as lifted', new Quaternion()],
  ['turned over', new Quaternion().setFromEuler(new Euler(0, Math.PI, 0))],
  ['turned and tipped', new Quaternion().setFromEuler(new Euler(0.3, 0.7, -0.4))],
  ['upside down', new Quaternion().setFromEuler(new Euler(Math.PI, 0.3, 0))],
];

describe('the close-up view of the held frame (SPEC §6.3)', () => {
  for (const [name, rotation] of ROTATIONS) {
    it(`keeps the comb under the pointer on a frame ${name}`, () => {
      const from = screenRay(0.1, -0.05);
      const to = screenRay(0.14, -0.02);
      for (const zoom of [1, 0.7, 1.3]) {
        const next = step(CENTRED, rotation, from, to, zoom);
        expect(next.zoom).toBe(zoom);
        const before = combUnder(CENTRED, rotation, from);
        expect(combUnder(next, rotation, to).distanceTo(before)).toBeLessThan(1e-9);
      }
    });
  }

  it('stops at the zoom limits', () => {
    const ray = screenRay(0, 0);
    expect(step(CENTRED, new Quaternion(), ray, ray, 0.01).zoom).toBe(ZOOM_MIN_SCALE);
    expect(step(CENTRED, new Quaternion(), ray, ray, 50).zoom).toBe(ZOOM_MAX_SCALE);
  });

  it('moves an edge-on frame along its height and never throws it sideways', () => {
    const edgeOn = new Quaternion().setFromUnitVectors(
      new Vector3(0, 0, 1),
      OFFSET.clone().normalize(),
    );
    const next = step(CENTRED, edgeOn, screenRay(0, 0), screenRay(0.05, -0.1));
    expect(next.centre.y).toBeGreaterThan(0.05);
    expect(Math.abs(next.centre.z)).toBeLessThan(0.01);
  });

  it('keeps the middle of the view on the frame for any pan, zoom and rotation', () => {
    const random = mulberry32(100);
    const spread = (size: number): number => (random() - 0.5) * 2 * size;
    const rotations = [];
    for (let yaw = 0; yaw < 360; yaw += 15) {
      for (let tip = 0; tip < 360; tip += 15) {
        const angles = new Euler((tip * Math.PI) / 180, (yaw * Math.PI) / 180, spread(1));
        rotations.push(new Quaternion().setFromEuler(angles));
      }
    }

    let view = CENTRED;
    let outside = 0;
    for (const rotation of rotations) {
      for (let index = 0; index < 10; index += 1) {
        const from = screenRay(spread(0.6), spread(0.42));
        const to = screenRay(spread(0.6), spread(0.42));
        view = step(view, rotation, from, to, view.zoom * (0.5 + random()));
        const { y, z } = view.centre;
        // Written so that a NaN counts as outside too.
        const on = Math.abs(y) <= EXTENT.halfHeight && Math.abs(z) <= EXTENT.halfWidth;
        if (!on) outside += 1;
      }
    }
    expect(outside).toBe(0);
  });
});
