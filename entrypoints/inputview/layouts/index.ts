import type { LatinLayoutId, LayoutId, ScriptId } from '@/lib/shared-types';

import { colemakSpec } from './colemak';
import { dvorakSpec } from './dvorak';
import { buildLatinLayout, commaKey, enterKey, kFrameUnits, kSplitGap, type LatinFrameSpec, periodKey } from './frame';
import { hangulLayout } from './hangul';
import { kanaLayout } from './kana';
import { qwertySpec } from './qwerty';
import { sym2Layout, symLayout } from './symbols';
import { type KeyboardLayout, type KeyDef, type LayerId, stroke } from './types';
import { zhuyinLayout } from './zhuyin';

export { numpadLayout } from './numpad';

const latinSpecs: Record<LatinLayoutId, LatinFrameSpec> = {
  qwerty: qwertySpec,
  colemak: colemakSpec,
  dvorak: dvorakSpec,
};

const staticLayouts: Partial<Record<LayoutId, KeyboardLayout>> = {
  zhuyin: zhuyinLayout,
  kana: kanaLayout,
  hangul: hangulLayout,
};

// Latin layouts are built per ASCII mode (Dvorak's punctuation caps differ);
// non-Latin layouts are static data. Unknown ids fall back to QWERTY so a bad
// binding still yields a usable keyboard.
export function getLayout(id: LayoutId, ascii: boolean): KeyboardLayout {
  const spec = latinSpecs[id as LatinLayoutId];
  if (spec) return buildLatinLayout(spec, ascii);
  return staticLayouts[id] ?? buildLatinLayout(qwertySpec, ascii);
}

export function getLayerLayout(layer: 'sym' | 'sym2', script: ScriptId, ascii: boolean): KeyboardLayout {
  return layer === 'sym' ? symLayout(script, ascii) : sym2Layout();
}

// Every layout that can appear on screen, in both ASCII modes and every
// script's symbol page — the layout-validation tests iterate this, so new
// layouts get structural checks for free.
export function allLayouts(): KeyboardLayout[] {
  return [
    ...Object.values(latinSpecs).flatMap(spec => [buildLatinLayout(spec, false), buildLatinLayout(spec, true)]),
    ...Object.values(staticLayouts) as KeyboardLayout[],
    ...(['zh', 'ja', 'ko'] as const).map(script => symLayout(script, false)),
    symLayout('zh', true),
    sym2Layout(),
  ];
}

export interface BottomRowContext {
  // Which layer the bottom row sits under; decides the layer-toggle slot.
  layer: LayerId;
  asciiMode: boolean;
  // Painted on the space bar.
  spaceLabel: string;
  // Writing system of the active schema — decides the language badge on
  // the ASCII toggle. NOT derivable from the layout: romaji-driven Japanese
  // schemas use a qwerty layout but must still show あ/A.
  script: ScriptId;
  // Unit basis of the layout above (KeyboardLayout.units); the row's widths
  // are scaled to it so the spec's fractions hold on the wider grids.
  units?: number;
}

// ASCII-toggle labels per script: shows the CURRENT mode.
function asciiToggleLabel(script: ScriptId, asciiMode: boolean): string {
  switch (script) {
    case 'ja':
      return asciiMode ? 'A' : 'あ';
    case 'ko':
      return asciiMode ? 'A' : '한';
    default:
      return asciiMode ? '英' : '中';
  }
}

// The shared bottom row, the Keyline spec's fractions (§02):
// [layer toggle 1u][中/英 1u][，1u][space 4u][。1u][Enter 2u].
// Two amendments to the spec's drawing: the layer toggle sits in its ☺ slot
// (emoji is one tap away in the toolbar — a board with no symbols access is
// unusable), and there is no hide key (the toolbar's trailing button hides).
//
// On a split board (units > kFrameUnits) the space bar is cut in half by the
// same seam as the rows above, so both thumbs get a space key of their own.
// The seam is paid for out of the space bar, keeping the row's total at
// `units` and the seam aligned with row 1's.
export function bottomRow(ctx: BottomRowContext): KeyDef[] {
  const units = ctx.units ?? kFrameUnits;
  const scale = units / kFrameUnits;
  const width = (base: number) => base * scale;

  const layerToggle: KeyDef = ctx.layer === 'main'
    ? { id: 'to-sym', label: '?123', kind: 'function', action: { type: 'layer', layer: 'sym' }, width: width(1) }
    : { id: 'to-main', label: 'ABC', kind: 'function', action: { type: 'layer', layer: 'main' }, width: width(1) };

  const asciiToggle: KeyDef = {
    id: 'ascii-toggle',
    label: asciiToggleLabel(ctx.script, ctx.asciiMode),
    kind: 'function',
    action: { type: 'toggleAscii' },
    width: width(1),
  };

  const comma: KeyDef = { ...commaKey(ctx.asciiMode, ctx.script), width: width(1) };
  const period: KeyDef = { ...periodKey(ctx.asciiMode, ctx.script), width: width(1) };

  const split = units > kFrameUnits;
  const space: KeyDef[] = split
    ? [
        // The schema name paints on the left half only; the right half is the
        // same space key (its accessible name comes from the shared i18n key).
        { id: 'Space', label: ctx.spaceLabel, kind: 'space', action: stroke(' ', 'Space'), width: (width(4) - kSplitGap) / 2 },
        { id: 'split-gap-bottom', label: ' ', kind: 'spacer', action: { type: 'none' }, width: kSplitGap },
        { id: 'Space-right', label: '', kind: 'space', action: stroke(' ', 'Space'), width: (width(4) - kSplitGap) / 2 },
      ]
    : [{ id: 'Space', label: ctx.spaceLabel, kind: 'space', action: stroke(' ', 'Space'), width: width(4) }];

  return [
    layerToggle,
    asciiToggle,
    comma,
    ...space,
    period,
    { ...enterKey, width: width(2) },
  ];
}
