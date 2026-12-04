import { describe, expect, it } from 'vitest';
import { dimensions, millimetresToMetres } from './dimensions';
import { hiveExternalSize } from './hive';
import {
  canRemove,
  canReturn,
  createHiveOpeningState,
  focusComponent,
  isHiveClosed,
  isRemoved,
  nextToRemove,
  nextToReturn,
  REMOVAL_ORDER,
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
