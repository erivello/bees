import { describe, expect, it } from 'vitest';
import { CELL_CONTENTS } from './comb';
import { cellInfoKeys } from './cell-info';

describe('cell identification card', () => {
  it('points every cell content at a name and an explanation (R15.b)', () => {
    for (const content of CELL_CONTENTS) {
      const keys = cellInfoKeys(content);
      expect(keys.name, content).toMatch(/^cell\.[A-Za-z]+\.name$/);
      expect(keys.explanation, content).toBe(keys.name.replace(/\.name$/, '.explanation'));
    }
  });

  it('shows one card for every pollen colour', () => {
    const pollen = cellInfoKeys('pollenAmber');
    expect(cellInfoKeys('pollenOlive')).toEqual(pollen);
    expect(cellInfoKeys('pollenRust')).toEqual(pollen);
    expect(pollen).toEqual({ name: 'cell.pollen.name', explanation: 'cell.pollen.explanation' });
  });

  it('keeps the young and mature larvae apart while naming both "Larva di operaia"', () => {
    expect(cellInfoKeys('youngLarva')).not.toEqual(cellInfoKeys('matureLarva'));
    expect(cellInfoKeys('youngLarva').name).toBe('cell.youngLarva.name');
    expect(cellInfoKeys('matureLarva').name).toBe('cell.matureLarva.name');
  });
});
