import type { Board, CandyColor, Pos, SpecialType, Tile } from '../types/contracts';
import { ALL_COLORS } from '../types/contracts';

export function rowCells(board: Board, r: number): Pos[] {
  if (r < 0 || r >= board.length) return [];
  const out: Pos[] = [];
  for (let c = 0; c < board[0].length; c++) out.push({ r, c });
  return out;
}

export function colCells(board: Board, c: number): Pos[] {
  if (c < 0 || c >= (board[0]?.length ?? 0)) return [];
  const out: Pos[] = [];
  for (let r = 0; r < board.length; r++) out.push({ r, c });
  return out;
}

export function squareCells(board: Board, center: Pos, radius: number): Pos[] {
  const out: Pos[] = [];
  for (let r = center.r - radius; r <= center.r + radius; r++)
    for (let c = center.c - radius; c <= center.c + radius; c++)
      if (r >= 0 && c >= 0 && r < board.length && c < board[0].length) out.push({ r, c });
  return out;
}

export function colorCells(board: Board, color: CandyColor): Pos[] {
  const out: Pos[] = [];
  for (let r = 0; r < board.length; r++)
    for (let c = 0; c < board[0].length; c++) {
      const t = board[r][c].tile;
      if (!board[r][c].void && t && !t.ingredient && t.color === color) out.push({ r, c });
    }
  return out;
}

export function allCells(board: Board): Pos[] {
  const out: Pos[] = [];
  for (let r = 0; r < board.length; r++) for (let c = 0; c < board[0].length; c++) out.push({ r, c });
  return out;
}

/** Most common matchable colour on the board (ties broken by palette order). */
export function mostCommonColor(board: Board): CandyColor | null {
  const counts = new Map<CandyColor, number>();
  for (const row of board)
    for (const cell of row) {
      const t = cell.tile;
      if (!cell.void && t && !t.ingredient && t.color) counts.set(t.color, (counts.get(t.color) ?? 0) + 1);
    }
  let best: CandyColor | null = null;
  let bestN = 0;
  for (const col of ALL_COLORS) {
    const n = counts.get(col) ?? 0;
    if (n > bestN) {
      best = col;
      bestN = n;
    }
  }
  return best;
}

/** Cells hit when a single special at `pos` activates on its own. */
export function activationArea(board: Board, pos: Pos, tile: Tile): Pos[] {
  switch (tile.special) {
    case 'lineH':
      return rowCells(board, pos.r);
    case 'lineV':
      return colCells(board, pos.c);
    case 'bomb':
      return squareCells(board, pos, 1);
    case 'rainbow': {
      const col = mostCommonColor(board);
      return col ? colorCells(board, col) : [];
    }
    default:
      return [];
  }
}

const isLine = (s: SpecialType) => s === 'lineH' || s === 'lineV';

export type ComboKind =
  | 'rainbowRainbow'
  | 'rainbowLine'
  | 'rainbowBomb'
  | 'rainbowColor'
  | 'lineLine'
  | 'lineBomb'
  | 'bombBomb';

/** Determine the combo kind for two swapped tiles, or null if this is not a combo swap. */
export function comboKind(a: Tile, b: Tile): ComboKind | null {
  const sa = a.special;
  const sb = b.special;
  if (sa === 'rainbow' && sb === 'rainbow') return 'rainbowRainbow';
  if (sa === 'rainbow' || sb === 'rainbow') {
    const other = sa === 'rainbow' ? b : a;
    if (other.ingredient) return null;
    if (isLine(other.special)) return 'rainbowLine';
    if (other.special === 'bomb') return 'rainbowBomb';
    return 'rainbowColor';
  }
  if (sa === 'none' || sb === 'none') return null;
  if (isLine(sa) && isLine(sb)) return 'lineLine';
  if (sa === 'bomb' && sb === 'bomb') return 'bombBomb';
  return 'lineBomb';
}

/** Area for non-rainbow combos centred on `center`. */
export function comboArea(board: Board, kind: ComboKind, center: Pos): Pos[] {
  switch (kind) {
    case 'lineLine':
      return [...rowCells(board, center.r), ...colCells(board, center.c)];
    case 'lineBomb': {
      const out: Pos[] = [];
      for (let d = -1; d <= 1; d++) out.push(...rowCells(board, center.r + d), ...colCells(board, center.c + d));
      return out;
    }
    case 'bombBomb':
      return squareCells(board, center, 2);
    case 'rainbowRainbow':
      return allCells(board);
    default:
      return [];
  }
}
