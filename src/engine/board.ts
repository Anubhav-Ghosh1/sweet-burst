import type { Board, Cell, CandyColor, LevelConfig, Pos, Tile } from '../types/contracts';
import { ALL_COLORS } from '../types/contracts';
import { Rng } from './rng';

export function isAdjacent(a: Pos, b: Pos): boolean {
  return Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;
}

export function inBounds(board: Board, p: Pos): boolean {
  return p.r >= 0 && p.c >= 0 && p.r < board.length && p.c < (board[0]?.length ?? 0);
}

export function cloneTile(t: Tile): Tile {
  const n: Tile = { id: t.id, color: t.color, special: t.special };
  if (t.ingredient) n.ingredient = true;
  return n;
}

export function cloneCell(c: Cell): Cell {
  return { void: c.void, blocker: c.blocker, tile: c.tile ? cloneTile(c.tile) : null };
}

/** Deep copy (new cell and tile objects). */
export function cloneBoard(board: Board): Board {
  const out: Board = new Array(board.length);
  for (let r = 0; r < board.length; r++) {
    const row = board[r];
    const nr: Cell[] = new Array(row.length);
    for (let c = 0; c < row.length; c++) nr[c] = cloneCell(row[c]);
    out[r] = nr;
  }
  return out;
}

/** Cell can never hold a tile right now (void, stone, chocolate). */
export function isSolid(cell: Cell): boolean {
  return cell.void || cell.blocker === 'stone' || cell.blocker === 'chocolate';
}

export function isIce(cell: Cell): boolean {
  return cell.blocker === 'ice' || cell.blocker === 'ice2';
}

/** Cell's tile is fixed in place for gravity / swapping. */
export function isFixed(cell: Cell): boolean {
  return isSolid(cell) || isIce(cell);
}

/** Cell holds a tile that the player may swap. */
export function isSwappable(cell: Cell): boolean {
  return !cell.void && cell.tile !== null && !isIce(cell);
}

/** Colour that participates in matches, or null. */
export function matchColor(cell: Cell): CandyColor | null {
  if (cell.void || !cell.tile || cell.tile.ingredient) return null;
  return cell.tile.color;
}

/** Colours used by a level (deterministic rotation of the palette by seed). */
export function levelColors(level: LevelConfig): CandyColor[] {
  const n = Math.max(3, Math.min(6, level.colorCount));
  const off = level.seed % ALL_COLORS.length;
  const out: CandyColor[] = [];
  for (let i = 0; i < n; i++) out.push(ALL_COLORS[(off + i) % ALL_COLORS.length]);
  return out;
}

/** Lowest cell of a column that can hold a moving tile: the ingredient exit. */
export function exitRow(board: Board, c: number): number {
  for (let r = board.length - 1; r >= 0; r--) {
    if (!isFixed(board[r][c])) return r;
  }
  return -1;
}

export function countIngredients(board: Board): number {
  let n = 0;
  for (const row of board) for (const cell of row) if (cell.tile?.ingredient) n++;
  return n;
}

/** Colour that would not create a 3-run with already filled left/up neighbours. */
export function safeColor(board: Board, r: number, c: number, colors: CandyColor[], rng: Rng): CandyColor {
  const banned: CandyColor[] = [];
  if (c >= 2) {
    const a = matchColor(board[r][c - 1]);
    if (a && a === matchColor(board[r][c - 2])) banned.push(a);
  }
  if (r >= 2) {
    const a = matchColor(board[r - 1][c]);
    if (a && a === matchColor(board[r - 2][c])) banned.push(a);
  }
  // also check right/down in case those cells are already filled (used by recolour passes)
  const cols = board[0].length;
  const rows = board.length;
  if (c + 2 < cols) {
    const a = matchColor(board[r][c + 1]);
    if (a && a === matchColor(board[r][c + 2])) banned.push(a);
  }
  if (c >= 1 && c + 1 < cols) {
    const a = matchColor(board[r][c - 1]);
    if (a && a === matchColor(board[r][c + 1])) banned.push(a);
  }
  if (r + 2 < rows) {
    const a = matchColor(board[r + 1][c]);
    if (a && a === matchColor(board[r + 2][c])) banned.push(a);
  }
  if (r >= 1 && r + 1 < rows) {
    const a = matchColor(board[r - 1][c]);
    if (a && a === matchColor(board[r + 1][c])) banned.push(a);
  }
  const allowed = colors.filter((x) => !banned.includes(x));
  return rng.pick(allowed.length ? allowed : colors);
}
