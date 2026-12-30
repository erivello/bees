import { describe, expect, it } from 'vitest';
import {
  BufferGeometry,
  DirectionalLight,
  Group,
  InstancedMesh,
  Material,
  Mesh,
  PerspectiveCamera,
  Scene,
} from 'three';
import { createShadowUpdates } from './shadow-updates';

function createScene() {
  const scene = new Scene();
  const sun = new DirectionalLight();
  const hive = new Group();
  const frame = new Mesh();
  frame.castShadow = true;
  const cells = new InstancedMesh(new BufferGeometry(), new Material(), 5);
  hive.add(frame, cells);
  scene.add(sun, sun.target, hive);
  const shadows = createShadowUpdates(scene, sun);
  /** Updates like the loop does, then clears the flag like the renderer does. */
  const draw = (): boolean => {
    shadows.update();
    const redrawn = sun.shadow.needsUpdate;
    sun.shadow.needsUpdate = false;
    return redrawn;
  };
  return { scene, sun, hive, frame, cells, shadows, draw };
}

describe('shadow map updates', () => {
  it('draws the shadow map once and then leaves it alone while nothing moves', () => {
    const { sun, draw } = createScene();

    expect(sun.shadow.autoUpdate).toBe(false);
    expect(draw()).toBe(true);
    expect(draw()).toBe(false);
    expect(draw()).toBe(false);
  });

  it('ignores the camera, so orbiting redraws no shadow', () => {
    const { draw } = createScene();
    const camera = new PerspectiveCamera();
    draw();

    camera.position.set(1, 2, 3);

    expect(draw()).toBe(false);
  });

  it.each([
    ['a caster moves', ({ frame }) => frame.position.setY(1)],
    ['a caster turns', ({ frame }) => frame.rotateY(0.1)],
    ['a parent moves', ({ hive }) => hive.position.setX(1)],
    ['a caster is hidden', ({ frame }) => (frame.visible = false)],
    ['a caster stops casting', ({ frame }) => (frame.castShadow = false)],
    ['fewer instances are drawn', ({ cells }) => (cells.count = 2)],
    ['a caster is added', ({ hive }) => hive.add(new Mesh())],
    ['a caster is removed', ({ frame }) => frame.removeFromParent()],
    ['a caster replaces another', ({ hive, frame }) => hive.remove(frame).add(new Mesh())],
    ['the sun moves', ({ sun }) => sun.position.setX(5)],
    ['the settings change', ({ shadows }) => shadows.invalidate()],
  ] satisfies [string, (scene: ReturnType<typeof createScene>) => unknown][])(
    'redraws once when %s',
    (_, change) => {
      const context = createScene();
      context.draw();

      change(context);

      expect(context.draw()).toBe(true);
      expect(context.draw()).toBe(false);
    },
  );

  it('keeps the request until the renderer has drawn the map', () => {
    const { sun, frame, shadows } = createScene();
    shadows.update();
    frame.position.setY(1);
    shadows.update();
    shadows.update();

    expect(sun.shadow.needsUpdate).toBe(true);
  });
});
