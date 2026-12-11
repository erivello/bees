import { describe, expect, it } from 'vitest';
import {
  frameRackExternalSize,
  frameRackPlacement,
  frameRackSlotCount,
  frameRackSlotOffsets,
  frameRackSlotPosition,
  nextFreeFrameRackSlot,
} from './frame-rack';
import { dimensions, millimetresToMetres } from './dimensions';
import { hiveExternalSize } from './hive';

const mm = millimetresToMetres;

describe('frame rack slots', () => {
  it('has room for every brood and super frame (R11.c)', () => {
    const total = dimensions.broodBox.frameCount + dimensions.superBox.frameCount;

    expect(total).toBe(19);
    expect(frameRackSlotCount()).toBe(19);
    expect(frameRackSlotOffsets()).toHaveLength(19);
  });

  it('lines the slots up front to back at the configured spacing', () => {
    const offsets = frameRackSlotOffsets();
    const spacing = dimensions.frameRack.slotSpacing;

    for (let index = 1; index < offsets.length; index += 1) {
      expect((offsets[index] ?? 0) - (offsets[index - 1] ?? 0)).toBeCloseTo(spacing, 9);
    }
    expect((offsets[0] ?? 0) + (offsets[offsets.length - 1] ?? 0)).toBeCloseTo(0, 9);
  });

  it('hands out free slots until all nineteen frames hang on the rack', () => {
    const occupied = new Set<number>();
    const slots: number[] = [];

    for (let index = 0; index < frameRackSlotCount(); index += 1) {
      const slot = nextFreeFrameRackSlot(occupied);
      expect(slot).not.toBeNull();
      if (slot === null) {
        return;
      }
      expect(occupied.has(slot)).toBe(false);
      occupied.add(slot);
      slots.push(slot);
    }

    expect(new Set(slots).size).toBe(19);
    expect(nextFreeFrameRackSlot(occupied)).toBeNull();
  });

  it('reuses a slot once a frame is taken back', () => {
    const occupied = new Set([0, 1, 2]);
    const slot = nextFreeFrameRackSlot(occupied);

    expect(slot).toBe(3);
    occupied.delete(1);
    expect(nextFreeFrameRackSlot(occupied)).toBe(1);
  });
});

describe('frame rack measures', () => {
  it('is a two-rail stand with a slot for every frame', () => {
    const rack = frameRackExternalSize();
    const { frameRack, broodBox, broodFrame } = dimensions;
    const railCentre = broodBox.topBarLength / 2 - broodFrame.lugLength / 2;
    const expectedLength = 2 * (railCentre + Math.max(frameRack.railWidth, frameRack.legWidth) / 2);
    const expectedWidth =
      (frameRackSlotCount() - 1) * frameRack.slotSpacing + 2 * frameRack.endMargin;

    expect(rack.length).toBeCloseTo(expectedLength, 9);
    expect(rack.width).toBeCloseTo(expectedWidth, 9);
    expect(rack.height).toBeCloseTo(frameRack.railHeight, 9);
  });

  it('stands on the ground on the right of the hive, clear of it', () => {
    const placement = frameRackPlacement();
    const rack = frameRackExternalSize();
    const hiveHalfLength = mm(hiveExternalSize().length) / 2;
    const clearance = mm(dimensions.frameRack.clearance);

    expect(placement.y).toBe(0);
    expect(placement.z).toBe(0);
    expect(placement.x - mm(rack.length) / 2).toBeGreaterThanOrEqual(
      hiveHalfLength + clearance - 1e-9,
    );
    expect(placement.x).toBeGreaterThan(0);
  });

  it('hangs a frame by its lugs with the top bar on the rails', () => {
    const offsets = frameRackSlotOffsets();
    const slot = 4;

    for (const kind of ['brood', 'super'] as const) {
      const box = kind === 'super' ? dimensions.superBox : dimensions.broodBox;
      const frame = kind === 'super' ? dimensions.superFrame : dimensions.broodFrame;
      const position = frameRackSlotPosition(kind, slot);
      const expectedY = dimensions.frameRack.railHeight - (box.frameHeight - frame.lugThickness);

      expect(position.x).toBeCloseTo(0, 9);
      expect(position.y).toBeCloseTo(mm(expectedY), 9);
      expect(position.z).toBeCloseTo(mm(offsets[slot] ?? 0), 9);
    }
  });

  it('rejects a slot the rack does not have', () => {
    expect(() => frameRackSlotPosition('brood', 19)).toThrow('19');
  });
});
