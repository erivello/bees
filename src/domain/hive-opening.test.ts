import { describe, expect, it } from 'vitest';
import type { FrameKind } from './comb';
import { dimensions, millimetresToMetres } from './dimensions';
import { hiveExternalSize, hiveLayout } from './hive';
import {
  canExtractFrames,
  canRemove,
  canReturn,
  componentFrameBox,
  createHiveOpeningState,
  focusComponent,
  isHiveClosed,
  isHiveFullyOpen,
  isRemoved,
  isReturnBlockedByFrames,
  nextToRemove,
  nextToReturn,
  REMOVAL_ORDER,
  removableComponentCentre,
  removableComponentSizes,
  removeComponent,
  restingPositions,
  returnComponent,
} from './hive-opening';

const mm = millimetresToMetres;

describe('hive opening order', () => {
  it('starts closed with only the roof ready to come off', () => {
    const state = createHiveOpeningState();

    expect(isHiveClosed(state)).toBe(true);
    expect(nextToRemove(state)).toBe('roof');
    expect(nextToReturn(state)).toBeNull();

    for (const component of REMOVAL_ORDER) {
      expect(canRemove(state, component)).toBe(component === 'roof');
      expect(canReturn(state, component)).toBe(false);
    }
  });

  it('takes the components off from the roof down to the queen excluder', () => {
    let state = createHiveOpeningState();

    for (const component of REMOVAL_ORDER) {
      expect(canRemove(state, component)).toBe(true);
      state = removeComponent(state, component);
      expect(isRemoved(state, component)).toBe(true);
    }

    expect(nextToRemove(state)).toBeNull();
    expect(nextToReturn(state)).toBe('queenExcluder');
    expect(isHiveClosed(state)).toBe(false);
  });

  it('refuses to remove a component while something rests on top of it', () => {
    const state = createHiveOpeningState();

    for (const component of ['innerCover', 'super', 'queenExcluder'] as const) {
      expect(canRemove(state, component)).toBe(false);
      expect(() => removeComponent(state, component)).toThrow(component);
    }

    const roofOff = removeComponent(state, 'roof');
    expect(canRemove(roofOff, 'innerCover')).toBe(true);
    expect(() => removeComponent(roofOff, 'super')).toThrow('super');
    expect(() => removeComponent(roofOff, 'queenExcluder')).toThrow('queenExcluder');
  });

  it('puts the components back in reverse order until the hive is closed', () => {
    let state = createHiveOpeningState();
    for (const component of REMOVAL_ORDER) {
      state = removeComponent(state, component);
    }

    for (const component of [...REMOVAL_ORDER].reverse()) {
      expect(canReturn(state, component)).toBe(true);
      state = returnComponent(state, component);
      expect(isRemoved(state, component)).toBe(false);
    }

    expect(isHiveClosed(state)).toBe(true);
    expect(nextToRemove(state)).toBe('roof');
  });

  it('refuses to return a component out of inspection order', () => {
    const roofOff = removeComponent(createHiveOpeningState(), 'roof');

    expect(canReturn(roofOff, 'innerCover')).toBe(false);
    expect(() => returnComponent(roofOff, 'innerCover')).toThrow('innerCover');
    expect(canReturn(roofOff, 'roof')).toBe(true);
  });

  it('only lets frames out of a box that is still on the hive (R8)', () => {
    const closed = createHiveOpeningState();
    expect(isHiveFullyOpen(closed)).toBe(false);
    expect(canExtractFrames(closed, 'brood')).toBe(false);
    expect(canExtractFrames(closed, 'super')).toBe(false);

    const roofOff = removeComponent(closed, 'roof');
    const innerCoverOff = removeComponent(roofOff, 'innerCover');
    const superOff = removeComponent(innerCoverOff, 'super');
    const open = removeComponent(superOff, 'queenExcluder');

    // Super frames: the inner cover is off and the super is still in place.
    expect(canExtractFrames(innerCoverOff, 'super')).toBe(true);
    // A box set down on the ground keeps its frames.
    expect(canExtractFrames(superOff, 'super')).toBe(false);

    // Brood frames: everything above the brood box is off.
    expect(isHiveFullyOpen(open)).toBe(true);
    expect(canExtractFrames(open, 'brood')).toBe(true);
    expect(canExtractFrames(superOff, 'brood')).toBe(false);
  });

  it('focuses the depth of field on the most recently lifted component (SPEC §12.1)', () => {
    let state = createHiveOpeningState();
    expect(focusComponent(state)).toBeNull();

    state = removeComponent(state, 'roof');
    expect(focusComponent(state)).toBe('roof');

    state = removeComponent(state, 'innerCover');
    expect(focusComponent(state)).toBe('innerCover');

    state = returnComponent(state, 'innerCover');
    expect(focusComponent(state)).toBe('roof');

    state = returnComponent(state, 'roof');
    expect(focusComponent(state)).toBeNull();
  });
});

describe('closing a box while its frames are out (R13)', () => {
  it('names the box whose frames block each component', () => {
    expect(componentFrameBox('queenExcluder')).toBe('brood');
    expect(componentFrameBox('super')).toBe('brood');
    expect(componentFrameBox('innerCover')).toBe('super');
    expect(componentFrameBox('roof')).toBeNull();
  });

  it('blocks a component while a frame of its own box is out', () => {
    const broodOut = new Set<FrameKind>(['brood']);

    expect(isReturnBlockedByFrames('queenExcluder', broodOut)).toBe(true);
    expect(isReturnBlockedByFrames('super', broodOut)).toBe(true);
    expect(isReturnBlockedByFrames('innerCover', broodOut)).toBe(false);
    expect(isReturnBlockedByFrames('roof', broodOut)).toBe(false);
  });

  it('blocks the inner cover while a super frame is out', () => {
    const superOut = new Set<FrameKind>(['super']);

    expect(isReturnBlockedByFrames('queenExcluder', superOut)).toBe(false);
    expect(isReturnBlockedByFrames('super', superOut)).toBe(false);
    expect(isReturnBlockedByFrames('innerCover', superOut)).toBe(true);
    expect(isReturnBlockedByFrames('roof', superOut)).toBe(false);
  });

  it('lets every component back once all frames are in place', () => {
    const noFramesOut = new Set<FrameKind>();

    for (const component of REMOVAL_ORDER) {
      expect(isReturnBlockedByFrames(component, noFramesOut)).toBe(false);
    }
  });
});

describe('depth-of-field focus point', () => {
  it('puts the focus at the component centre, not at the removable group origin', () => {
    const layout = hiveLayout();
    const sizes = removableComponentSizes();
    const resting = restingPositions();
    const installed = {
      roof: layout.roof,
      innerCover: layout.innerCover,
      super: layout.superBox,
      queenExcluder: layout.queenExcluder,
    };

    for (const component of REMOVAL_ORDER) {
      const place = installed[component];
      const offset = {
        x: resting[component].x - place.x,
        y: resting[component].y - place.y,
        z: resting[component].z - place.z,
      };
      const centre = removableComponentCentre(component, place, offset);
      const halfHeight = mm(sizes[component].height) / 2;

      expect(centre.x).toBeCloseTo(resting[component].x, 9);
      expect(centre.z).toBeCloseTo(resting[component].z, 9);
      expect(centre.y).toBeCloseTo(resting[component].y + halfHeight, 9);
      // The group origin only follows the offset, so it would sit this far off.
      expect(Math.abs(centre.y - offset.y)).toBeGreaterThan(halfHeight / 2);
    }
  });

  it('follows the lift offset while a component is held', () => {
    const installed = hiveLayout().roof;
    const liftHeight = mm(dimensions.inspection.liftHeight);
    const base = removableComponentCentre('roof', installed);
    const lifted = removableComponentCentre('roof', installed, { x: 0, y: liftHeight, z: 0 });

    expect(lifted.y - base.y).toBeCloseTo(liftHeight, 9);
    expect(lifted.x).toBeCloseTo(base.x, 9);
    expect(lifted.z).toBeCloseTo(base.z, 9);
  });
});

describe('resting beside the hive', () => {
  it('sets every removed component on the ground to the left of the hive', () => {
    const positions = restingPositions();
    const sizes = removableComponentSizes();
    const halfHiveLength = mm(hiveExternalSize().length) / 2;
    const clearance = mm(dimensions.inspection.restClearance);

    for (const component of REMOVAL_ORDER) {
      const position = positions[component];
      const size = sizes[component];

      expect(position.y).toBe(0);
      expect(position.x + mm(size.length) / 2).toBeLessThanOrEqual(
        -halfHiveLength - clearance + 1e-9,
      );
    }
  });

  it('lays the components side by side without overlapping', () => {
    const positions = restingPositions();
    const sizes = removableComponentSizes();
    const spacing = mm(dimensions.inspection.restSpacing);

    for (let index = 1; index < REMOVAL_ORDER.length; index += 1) {
      const previous = REMOVAL_ORDER[index - 1] as (typeof REMOVAL_ORDER)[number];
      const current = REMOVAL_ORDER[index] as (typeof REMOVAL_ORDER)[number];
      const gap =
        positions[current].z -
        mm(sizes[current].width) / 2 -
        (positions[previous].z + mm(sizes[previous].width) / 2);

      expect(gap).toBeCloseTo(spacing, 6);
    }
  });
});
