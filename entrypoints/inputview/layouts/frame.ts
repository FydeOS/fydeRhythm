// Physical-frame builder for Latin layouts.
//
// The frame is the Keyline spec's grid map (§02): ten 1-unit letter columns,
// row 2 centred with half-unit spacers, Shift and Backspace anchored at the
// bottom corners of row 3 at 1.5u. Enter is NOT here — it lives in the shared
// bottom row (index.ts), Gboard-style. Switching QWERTY/Colemak/Dvorak only
// remaps which letter is painted in which cell; the frame never reflows.
// Every row totals kSplitUnits: the ten letter columns plus the split seam.
//
// Split skin: an invisible full-height seam divides every row into left and
// right thumb zones, so the board can be held with both hands on a tablet.
// The seam adds kSplitGap to the basis instead of eating into the columns, so
// the keys keep their 1u columns and simply cede a sliver of width to the gap.

import type { ScriptId } from '@/lib/shared-types';

import { backspaceKey, char, charAlts, charKey, type KeyboardLayout, type KeyDef, letterKey, shiftKey, stroke, withSymbolHints } from './types';

export const kFrameUnits = 10;

// Width of the split seam, in frame units (≈5% of the board). The seam is a
// spacer cell: transparent and pointer-inert, so only the gap shows.
export const kSplitGap = 0.5;
// Basis of a split layout's rows: the ten columns plus the seam.
export const kSplitUnits = kFrameUnits + kSplitGap;

// Positional long-press data, FlorisBoard-style: digits over row 1, symbols
// over rows 2/3, Latin diacritics merged per letter.
const kRow1Digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
const kRow2Symbols = ['@', '#', '$', '%', '&', '-', '+', '(', ')'];
const kRow3Symbols = ['*', '"', "'", ':', ';', '!', '?'];

const kDiacritics: Record<string, string[]> = {
  a: ['à', 'á', 'â', 'ä', 'ã', 'å', 'ā', 'æ'],
  c: ['ç', 'ć', 'č'],
  e: ['è', 'é', 'ê', 'ë', 'ē'],
  i: ['ì', 'í', 'î', 'ï', 'ī'],
  n: ['ñ', 'ń'],
  o: ['ò', 'ó', 'ô', 'ö', 'õ', 'ō'],
  s: ['ß', 'ś', 'š'],
  u: ['ù', 'ú', 'û', 'ü', 'ū'],
  y: ['ý'],
  z: ['ź', 'ž'],
};

function spacer(id: string, width: number): KeyDef {
  return { id, label: ' ', kind: 'spacer', action: { type: 'none' }, width };
}

// Insert the split seam into a row: after the last key that still fits in the
// left half. Even rows split down the middle; odd rows keep the extra key on
// the right, matching where the thumbs sit on a tablet. The row's total grows
// by kSplitGap (the caller publishes kSplitUnits as the layout basis).
export function insertSplitSeam(row: KeyDef[], id: string): KeyDef[] {
  const total = row.reduce((sum, key) => sum + (key.width ?? 1), 0);
  let acc = 0;
  let at = 1;
  for (let i = 0; i < row.length - 1; i++) {
    acc += row[i].width ?? 1;
    if (acc > total / 2) break;
    at = i + 1;
  }
  return [
    ...row.slice(0, at),
    spacer(id, kSplitGap),
    ...row.slice(at),
  ];
}

// A letter cell. Dvorak's row-1 punctuation renders like the bottom-row pair:
// the same physical stroke under a CJK cap in Chinese mode. 、 has no key of
// its own anywhere — Rime's punctuator puts it on backslash, so the zh cap
// sends that stroke. Colemak's ';' stays a plain char key.
function cellKey(ch: string, ascii: boolean): KeyDef {
  if (/^[a-z]$/.test(ch)) return letterKey(ch, kDiacritics[ch]);
  if (ch === ',') return { id: 'dv-Comma', label: ascii ? ',' : '，', action: stroke(',', 'Comma') };
  if (ch === '.') return { id: 'dv-Period', label: ascii ? '.' : '。', action: stroke('.', 'Period') };
  if (ch === "'") {
    return ascii
      ? { id: 'dv-Quote', label: "'", action: stroke("'", 'Quote') }
      : { id: 'dv-Quote', label: '、', action: stroke('\\', 'Backslash') };
  }
  return charKey(ch);
}

export interface LatinFrameSpec {
  id: string;
  /** Letters (or chars) for the three rows, e.g. 'qwertyuiop'. */
  rows: [string, string, string];
}

// Punctuation pair on the bottom row. The cap shows the script's glyph and
// the action carries both identities (glyph + ASCII keystroke); classifyChar
// picks the branch per schema, so 大千 gets a literal ，while pinyin keeps
// the punctuator. Bubbles carry the direct CJK marks.
function commaKey(ascii: boolean, script: ScriptId): KeyDef {
  // Korean writes with Western punctuation (Gboard ko shows , . too), so the
  // ko caps stay ASCII even in 한 mode.
  if (ascii || script === 'ko') {
    return { id: 'Comma', label: ',', action: char(','), hint: '!', alts: charAlts(['!', ';', ':', '-', '@']) };
  }
  const ja = script === 'ja';
  return {
    id: 'Comma',
    label: ja ? '、' : '，',
    action: char(ja ? '、' : '，', ','),
    hint: ja ? '・' : '、',
    alts: ja ? charAlts(['・', '，', '。', '…']) : charAlts(['、', '！', '；', '：', '…']),
  };
}

function periodKey(ascii: boolean, script: ScriptId): KeyDef {
  if (ascii || script === 'ko') {
    return { id: 'Period', label: '.', action: char('.'), hint: '?', alts: charAlts(['?', '"', "'", '(', ')', '/']) };
  }
  const ja = script === 'ja';
  return {
    id: 'Period',
    label: '。',
    action: char('。', '.'),
    hint: '？',
    alts: ja ? charAlts(['？', '！', '「', '」', '…']) : charAlts(['？', '“', '”', '《', '》', '（', '）']),
  };
}

export const enterKey: KeyDef = {
  id: 'Enter',
  label: '↵',
  kind: 'enter',
  action: stroke('Enter', 'Enter'),
};

export function buildLatinLayout(spec: LatinFrameSpec, ascii: boolean): KeyboardLayout {
  const [r1, r2, r3] = spec.rows.map(s => [...s].map(ch => cellKey(ch, ascii)));

  // Row 1: ten letter columns fill the frame exactly.
  const row1 = withSymbolHints(r1, kRow1Digits);

  // Row 2: half-unit margins centre the home row; the letters share the
  // rest (1u for the 9-key home rows, 0.9u for Dvorak's ten — the spec's
  // 9% cells).
  const w2 = (kFrameUnits - 1) / r2.length;
  const row2: KeyDef[] = withSymbolHints(r2, kRow2Symbols)
    .map(k => (w2 === 1 ? k : { ...k, width: w2 }));
  row2.unshift(spacer('sp-home-l', 0.5));
  row2.push(spacer('sp-home-r', 0.5));

  // Row 3: Shift and Backspace anchor the corners; the letters share what is
  // left (1u for the 7-letter rows; Dvorak's nine squeeze to 7/9u).
  const w3 = (kFrameUnits - 3) / r3.length;
  const row3: KeyDef[] = withSymbolHints(r3, kRow3Symbols)
    .map(k => (w3 === 1 ? k : { ...k, width: w3 }));
  row3.unshift({ ...shiftKey, width: 1.5 });
  row3.push({ ...backspaceKey, width: 1.5 });

  const rows = [row1, row2, row3].map((row, i) => insertSplitSeam(row, `split-gap-${i + 1}`));
  return { id: spec.id, rows, units: kSplitUnits };
}

export { commaKey, periodKey };
