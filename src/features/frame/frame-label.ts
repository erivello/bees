import { t } from '../../core/i18n';

/** The two boxes that hold frames, as named to the beekeeper. */
export type FrameBoxKind = 'brood' | 'super';

/**
 * Text of the discreet label that names the frame held in the close-up view,
 * e.g. "Nido — telaino 4 di 10". Frame numbers are 1-based and run from the
 * beekeeper's left when facing the entrance (SPEC §6.3, R10).
 */
export function frameLabel(kind: FrameBoxKind, number: number, total: number): string {
  const box = kind === 'brood' ? t('frame.boxBrood') : t('frame.boxSuper');
  return t('frame.held')
    .replaceAll('{box}', box)
    .replaceAll('{number}', String(number))
    .replaceAll('{total}', String(total));
}
