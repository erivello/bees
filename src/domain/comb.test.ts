import { describe, expect, it } from 'vitest';
import {
  broodBoxWaxAge,
  broodComb,
  cellAt,
  CELL_CONTENTS,
  combCellSize,
  combContentShare,
  combGrid,
  isCellContent,
  POLLEN_CONTENTS,
  springColony,
  springFrameRole,
  superComb,
  superCombGrid,
  WAX_AGE,
  type CellContent,
  type Comb,
} from './comb';
import { dimensions } from './dimensions';

/** The frames carrying brood in the fixed spring layout, numbered from the left. */
const BROOD_FRAMES = [3, 4, 5, 6, 7, 8] as const;

const POLLEN_SET: ReadonlySet<CellContent> = new Set(POLLEN_CONTENTS);

function isPollen(content: CellContent): boolean {
  return POLLEN_SET.has(content);
}

function countCells(cells: readonly CellContent[], content: CellContent): number {
  return cells.filter((cell) => cell === content).length;
}

function columnsOf(comb: Comb, matches: (content: CellContent) => boolean): number[] {
  const columns: number[] = [];
  comb.cells.forEach((content, index) => {
    if (matches(content)) {
      columns.push(index % comb.columns);
    }
  });
  return columns;
}

function cellPositions(comb: Comb, wanted: CellContent): { column: number; row: number }[] {
  const positions: { column: number; row: number }[] = [];
  comb.cells.forEach((content, index) => {
    if (content === wanted) {
      positions.push({ column: index % comb.columns, row: Math.floor(index / comb.columns) });
    }
  });
  return positions;
}

describe('isCellContent', () => {
  it('accepts every listed cell content and rejects anything else', () => {
    for (const content of CELL_CONTENTS) {
      expect(isCellContent(content)).toBe(true);
    }
    expect(isCellContent('pupae')).toBe(false);
    expect(isCellContent('')).toBe(false);
    expect(isCellContent(undefined)).toBe(false);
    expect(isCellContent(3)).toBe(false);
  });
});

describe('fixed spring colony', () => {
  it('lays out the brood box side to side as R2 describes', () => {
    const { roles } = springColony();

    expect(roles).toHaveLength(dimensions.broodBox.frameCount);
    expect(roles).toEqual([
      'side',
      'stores',
      'brood',
      'brood',
      'brood',
      'brood',
      'brood',
      'brood',
      'stores',
      'side',
    ]);
  });

  it('numbers the frames from the left looking at the entrance', () => {
    expect(springFrameRole(1)).toBe('side');
    expect(springFrameRole(2)).toBe('stores');
    expect(springFrameRole(4)).toBe('brood');
    expect(springFrameRole(9)).toBe('stores');
    expect(springFrameRole(10)).toBe('side');
    expect(() => springFrameRole(0)).toThrow();
    expect(() => springFrameRole(11)).toThrow();
  });
});

describe('wax age by comb (R7)', () => {
  it('orders the wax from fresh new comb to the oldest brood wax', () => {
    expect(WAX_AGE.newComb).toBeLessThan(WAX_AGE.superComb);
    expect(WAX_AGE.superComb).toBeLessThan(WAX_AGE.outerBrood);
    expect(WAX_AGE.outerBrood).toBeLessThan(WAX_AGE.oldBrood);
    expect(WAX_AGE.newComb).toBe(0);
    expect(WAX_AGE.oldBrood).toBe(1);
    // Young super comb is light yellow, between near-white new comb and amber.
    expect(WAX_AGE.superComb).toBeGreaterThan(WAX_AGE.newComb);
  });

  it('gives the side frames the fresh new comb', () => {
    expect(broodBoxWaxAge(1)).toBe(WAX_AGE.newComb);
    expect(broodBoxWaxAge(dimensions.broodBox.frameCount)).toBe(WAX_AGE.newComb);
  });

  it('gives the stores frames older amber wax', () => {
    expect(broodBoxWaxAge(2)).toBe(WAX_AGE.outerBrood);
    expect(broodBoxWaxAge(dimensions.broodBox.frameCount - 1)).toBe(WAX_AGE.outerBrood);
  });

  it('darkens the brood frames towards the nest centre, from amber to brown', () => {
    for (const frameNumber of BROOD_FRAMES) {
      const age = broodBoxWaxAge(frameNumber);
      expect(age).toBeGreaterThanOrEqual(WAX_AGE.outerBrood);
      expect(age).toBeLessThanOrEqual(WAX_AGE.oldBrood);
    }

    // The oldest, darkest wax sits at the middle of the brood nest, the edges
    // of the nest are lighter.
    const first = BROOD_FRAMES[0] ?? 3;
    const last = BROOD_FRAMES[BROOD_FRAMES.length - 1] ?? 8;
    const centreAge = Math.min(
      broodBoxWaxAge(Math.floor((first + last) / 2)),
      broodBoxWaxAge(Math.ceil((first + last) / 2)),
    );
    expect(centreAge).toBeGreaterThan(broodBoxWaxAge(first));
    expect(centreAge).toBeGreaterThan(broodBoxWaxAge(last));
  });

  it('carries the wax age on every comb face, deterministically (ADR 0004)', () => {
    for (const face of ['front', 'back'] as const) {
      const comb = broodComb(5, face);
      expect(comb.waxAge).toBe(broodBoxWaxAge(5));
      expect(broodComb(5, face).waxAge).toBe(comb.waxAge);
    }
  });
});

describe('super comb wax (R7)', () => {
  it('gives every super comb the young, light-yellow super wax on both faces', () => {
    for (let frame = 1; frame <= dimensions.superBox.frameCount; frame += 1) {
      expect(superComb(frame, 'front').waxAge).toBe(WAX_AGE.superComb);
      expect(superComb(frame, 'back').waxAge).toBe(WAX_AGE.superComb);
    }
  });
});

describe('comb grid and cell sizes', () => {
  it('measures how much of the comb around a point holds one content', () => {
    const cells = Array<CellContent>(25).fill('empty');
    cells[12] = 'droneBrood'; // The middle of a 5 × 5 comb.
    cells[0] = 'droneBrood'; // Its top left corner.
    const comb: Comb = { columns: 5, rows: 5, waxAge: 0, cells };
    const cellSize = combCellSize('worker');

    expect(combContentShare(comb, 'droneBrood', 0, 0, 1)).toBeCloseTo(1 / 9);
    expect(combContentShare(comb, 'droneBrood', 0, 0, 2)).toBeCloseTo(2 / 25);
    // Beyond the edge there is no comb: the window is not stretched over it.
    expect(combContentShare(comb, 'droneBrood', -9 * cellSize, 9 * cellSize, 1)).toBeCloseTo(1 / 9);
    expect(combContentShare(comb, 'honey', 0, 0, 2)).toBe(0);
  });

  it('fills the frame with whole worker cells', () => {
    const { columns, rows } = combGrid();

    expect(columns).toBeGreaterThan(0);
    expect(rows).toBeGreaterThan(0);
    expect(columns * rows).toBeGreaterThan(1000);
  });

  it('reads the worker and drone cell sizes from the shared dimensions (R5.b)', () => {
    expect(combCellSize('worker')).toBeCloseTo(5.4);
    expect(combCellSize('drone')).toBeCloseTo(6.4);
    expect(combCellSize('worker')).toBe(dimensions.comb.cellSize);
    expect(combCellSize('drone')).toBe(dimensions.comb.droneCellSize);
    expect(combCellSize('drone')).toBeGreaterThan(combCellSize('worker'));
  });
});

describe('deterministic comb contents', () => {
  it('generates the same comb twice from the same seed (R1.b)', () => {
    for (const face of ['front', 'back'] as const) {
      const first = broodComb(4, face);
      const second = broodComb(4, face);

      expect(second).toEqual(first);
      expect(second.cells).toHaveLength(first.cells.length);
    }
  });

  it('does not depend on the selected month or weather (R1.a, R1.c)', () => {
    // The function takes no season: the same frame always gives the same comb,
    // whatever the sky settings are.
    const comb = broodComb(3, 'front');
    expect(broodComb(3, 'front')).toEqual(comb);
  });

  it('gives the two faces their own contents from the same colony (R4)', () => {
    const front = broodComb(5, 'front');
    const back = broodComb(5, 'back');

    expect(front.cells).toHaveLength(back.cells.length);
    expect(front.cells).not.toEqual(back.cells);
    // They are similar, not just different: the same colony layout on both.
    for (const comb of [front, back]) {
      const contents = new Set(comb.cells);
      expect(contents).toContain('egg');
      expect(contents).toContain('youngLarva');
      expect(contents).toContain('matureLarva');
      expect(contents).toContain('cappedBrood');
      expect(contents).toContain('honey');
      expect(comb.cells.filter(isPollen).length).toBeGreaterThan(0);
    }
  });

  it('fills every central brood frame with the whole spring nest (R2.a)', () => {
    for (const frameNumber of BROOD_FRAMES) {
      for (const face of ['front', 'back'] as const) {
        const comb = broodComb(frameNumber, face);
        const contents = new Set(comb.cells);

        for (const expected of [
          'egg',
          'youngLarva',
          'matureLarva',
          'cappedBrood',
          'droneBrood',
          'queenCup',
          'nectar',
          'honey',
          'empty',
        ] as const) {
          expect(contents, `frame ${frameNumber} ${face} misses ${expected}`).toContain(expected);
        }

        const pollen = POLLEN_CONTENTS.filter((content) => contents.has(content));
        expect(pollen.length, `frame ${frameNumber} ${face} needs several pollen colours`).toBe(
          POLLEN_CONTENTS.length,
        );
      }
    }
  });

  it('puts capped brood at the centre and the honey along the top', () => {
    const comb = broodComb(5, 'front');
    const middleColumn = Math.floor(comb.columns / 2);
    const middleRow = Math.floor(comb.rows / 2);

    expect(cellAt(comb, middleColumn, middleRow)).toBe('cappedBrood');
    expect(cellAt(comb, middleColumn, 0)).toBe('honey');
  });

  it('makes capped brood the bulk of the brood nest', () => {
    for (const frameNumber of BROOD_FRAMES) {
      const cells = broodComb(frameNumber, 'front').cells;
      const capped = countCells(cells, 'cappedBrood');
      const larvae = countCells(cells, 'youngLarva') + countCells(cells, 'matureLarva');

      expect(capped, `frame ${frameNumber}`).toBeGreaterThan(larvae);
      expect(capped).toBeGreaterThan(countCells(cells, 'egg'));
    }
  });

  it('rings the brood nest with pollen on both sides (R2.a)', () => {
    const comb = broodComb(6, 'front');
    const pollenColumns = columnsOf(comb, isPollen);

    expect(pollenColumns.length).toBeGreaterThan(0);
    expect(Math.min(...pollenColumns)).toBeLessThan(comb.columns / 2);
    expect(Math.max(...pollenColumns)).toBeGreaterThan(comb.columns / 2);
  });

  it('never puts brood in a stores frame', () => {
    for (const face of ['front', 'back'] as const) {
      const comb = broodComb(2, face);
      for (const content of [
        'egg',
        'youngLarva',
        'matureLarva',
        'cappedBrood',
        'droneBrood',
        'queenCup',
      ] as const) {
        expect(comb.cells).not.toContain(content);
      }
      expect(comb.cells).toContain('honey');
      expect(comb.cells).toContain('empty');
    }
  });

  it('leaves the outer frames partly drawn, comb above foundation below (R2.b)', () => {
    for (const face of ['front', 'back'] as const) {
      for (const frameNumber of [1, 10]) {
        const comb = broodComb(frameNumber, face);
        const { rows, columns } = comb;
        const contents = new Set(comb.cells);

        expect(contents).toEqual(new Set(['empty', 'undrawnFoundation']));

        // New comb in the upper part, smooth undrawn foundation below.
        for (let column = 0; column < columns; column += 1) {
          expect(cellAt(comb, column, 0), `frame ${frameNumber} ${face} top`).toBe('empty');
          expect(cellAt(comb, column, rows - 1), `frame ${frameNumber} ${face} bottom`).toBe(
            'undrawnFoundation',
          );
        }
      }
    }
  });

  it('draws every content of the spring colony', () => {
    const contents = new Set<CellContent>();
    for (let frameNumber = 1; frameNumber <= dimensions.broodBox.frameCount; frameNumber += 1) {
      for (const face of ['front', 'back'] as const) {
        for (const content of broodComb(frameNumber, face).cells) {
          contents.add(content);
        }
      }
    }

    for (const content of CELL_CONTENTS) {
      expect(contents).toContain(content);
    }
  });

  it('puts drone brood with domed cappings towards the lower edges (R2.a)', () => {
    for (const frameNumber of BROOD_FRAMES) {
      for (const face of ['front', 'back'] as const) {
        const comb = broodComb(frameNumber, face);
        const drone = cellPositions(comb, 'droneBrood');

        expect(drone.length, `frame ${frameNumber} ${face} drone brood`).toBeGreaterThan(0);
        for (const { column, row } of drone) {
          // Below the middle, away from the centre, never in the upper part.
          expect(row, `frame ${frameNumber} ${face} drone row`).toBeGreaterThan(comb.rows * 0.55);
          const horizontal = ((column + 0.5) / comb.columns) * 2 - 1;
          expect(Math.abs(horizontal), `frame ${frameNumber} ${face} drone edge`).toBeGreaterThan(
            0.4,
          );
        }

        // At least some of it hugs the bottom edge.
        expect(
          drone.some(({ row }) => row > comb.rows * 0.8),
          `frame ${frameNumber} ${face} drone near the bottom`,
        ).toBe(true);
      }
    }
  });

  it('hangs a few empty queen cups on the lower edge of the brood combs (R2.c)', () => {
    for (const frameNumber of BROOD_FRAMES) {
      for (const face of ['front', 'back'] as const) {
        const comb = broodComb(frameNumber, face);
        const cups = cellPositions(comb, 'queenCup');

        expect(cups.length, `frame ${frameNumber} ${face} queen cups`).toBeGreaterThan(0);
        for (const { row } of cups) {
          expect(row, `frame ${frameNumber} ${face} queen cup edge`).toBeGreaterThan(
            comb.rows * 0.9,
          );
        }
      }
    }
  });

  it('keeps queen cups and drone brood off stores and side frames', () => {
    for (const frameNumber of [1, 2, 9, 10]) {
      for (const face of ['front', 'back'] as const) {
        const contents = broodComb(frameNumber, face).cells;
        expect(contents).not.toContain('queenCup');
        expect(contents).not.toContain('droneBrood');
      }
    }
  });

  it('rejects brood frame numbers outside the brood box', () => {
    // The brood generator only knows the brood box; a super frame number is
    // rejected outright (its own generator is tested below).
    for (
      let frameNumber = dimensions.broodBox.frameCount + 1;
      frameNumber <= dimensions.broodBox.frameCount + dimensions.superBox.frameCount;
      frameNumber += 1
    ) {
      expect(() => broodComb(frameNumber, 'front')).toThrow();
    }
  });

  it('guards cell lookups to the comb', () => {
    const comb = broodComb(4, 'front');
    expect(() => cellAt(comb, -1, 0)).toThrow();
    expect(() => cellAt(comb, comb.columns, 0)).toThrow();
    expect(() => cellAt(comb, 0, comb.rows)).toThrow();
  });
});

describe('super combs', () => {
  it('fills the super frame with whole worker cells', () => {
    const { columns, rows } = superCombGrid();

    expect(columns).toBeGreaterThan(0);
    expect(rows).toBeGreaterThan(0);
    // A super frame is much shorter than a brood frame.
    expect(rows).toBeLessThan(combGrid().rows);
  });

  it('is drawn comb, mostly empty, with capped honey at the top (R3)', () => {
    for (let frameNumber = 1; frameNumber <= dimensions.superBox.frameCount; frameNumber += 1) {
      for (const face of ['front', 'back'] as const) {
        const comb = superComb(frameNumber, face);
        const contents = new Set(comb.cells);

        expect(contents, `super frame ${frameNumber} ${face}`).toContain('honey');
        expect(contents, `super frame ${frameNumber} ${face}`).toContain('empty');
        expect(countCells(comb.cells, 'empty')).toBeGreaterThan(comb.cells.length / 2);

        for (let column = 0; column < comb.columns; column += 1) {
          expect(cellAt(comb, column, 0), `super frame ${frameNumber} ${face} top`).toBe('honey');
        }
      }
    }
  });

  it('never holds eggs, larvae, brood or queen cups (R3.a)', () => {
    const brood: readonly CellContent[] = [
      'egg',
      'youngLarva',
      'matureLarva',
      'cappedBrood',
      'droneBrood',
      'queenCup',
      'undrawnFoundation',
    ];

    for (let frameNumber = 1; frameNumber <= dimensions.superBox.frameCount; frameNumber += 1) {
      for (const face of ['front', 'back'] as const) {
        const cells = superComb(frameNumber, face).cells;
        for (const content of brood) {
          expect(cells, `super frame ${frameNumber} ${face} has ${content}`).not.toContain(content);
        }
      }
    }
  });

  it('gathers fresh nectar in the central frames only (R3)', () => {
    for (let frameNumber = 1; frameNumber <= dimensions.superBox.frameCount; frameNumber += 1) {
      const central = Math.abs(frameNumber - (dimensions.superBox.frameCount + 1) / 2) <= 1;
      for (const face of ['front', 'back'] as const) {
        const comb = superComb(frameNumber, face);
        const nectar = countCells(comb.cells, 'nectar');

        if (central) {
          expect(nectar, `central super frame ${frameNumber} ${face}`).toBeGreaterThan(0);
        } else {
          expect(nectar, `edge super frame ${frameNumber} ${face} stays empty`).toBe(0);
        }
      }
    }
  });

  it('is deterministic and gives each face its own content (R1, R4)', () => {
    expect(superComb(5, 'front')).toEqual(superComb(5, 'front'));
    const front = superComb(5, 'front');
    const back = superComb(5, 'back');
    expect(front.cells).toHaveLength(back.cells.length);
    expect(front.cells).not.toEqual(back.cells);
  });

  it('rejects frame numbers outside the super box', () => {
    expect(() => superComb(0, 'front')).toThrow();
    expect(() => superComb(dimensions.superBox.frameCount + 1, 'front')).toThrow();
  });
});
