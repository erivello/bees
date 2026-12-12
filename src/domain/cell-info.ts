import type { CellContent } from './comb';

/**
 * What the identification card says about a cell. The three pollen colours
 * share one card, so the kind is not always the raw `CellContent`.
 */
export type CellInfoKind =
  | 'empty'
  | 'egg'
  | 'youngLarva'
  | 'matureLarva'
  | 'cappedBrood'
  | 'droneBrood'
  | 'queenCup'
  | 'pollen'
  | 'nectar'
  | 'honey'
  | 'undrawnFoundation';

/**
 * Every cell content the card must name and explain (R15.b). The Record keeps
 * the mapping exhaustive: a new `CellContent` fails to compile until it has a
 * card, instead of reaching the user with a missing translation.
 */
const CELL_INFO_KIND: Record<CellContent, CellInfoKind> = {
  empty: 'empty',
  egg: 'egg',
  youngLarva: 'youngLarva',
  matureLarva: 'matureLarva',
  cappedBrood: 'cappedBrood',
  droneBrood: 'droneBrood',
  queenCup: 'queenCup',
  pollenAmber: 'pollen',
  pollenOlive: 'pollen',
  pollenRust: 'pollen',
  nectar: 'nectar',
  honey: 'honey',
  undrawnFoundation: 'undrawnFoundation',
};

/** The translation keys of a cell's name and one-line explanation. */
export interface CellInfoKeys {
  readonly name: string;
  readonly explanation: string;
}

/** The translation keys the identification card reads for a cell content. */
export function cellInfoKeys(content: CellContent): CellInfoKeys {
  const kind = CELL_INFO_KIND[content];
  return {
    name: `cell.${kind}.name`,
    explanation: `cell.${kind}.explanation`,
  };
}
