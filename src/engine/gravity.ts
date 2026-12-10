import type { Board, CandyColor, CascadeStep, Tile } from '../types/contracts';
import { isFixed } from './board';
import { Rng } from './rng';

export interface RefillCtx {
  rng: Rng;
  nextTileId: number;
  colors: CandyColor[];
  /** how many more ingredients may still spawn (target - collected - on board) */
  ingredientsToSpawn: number;
  /** ingredients currently on board */
  ingredientsOnBoard: number;
  maxIngredientsOnBoard: number;
}

export function newTile(ctx: RefillCtx, color: CandyColor): Tile {
  return { id: ctx.nextTileId++, color, special: 'none' };
}

/**
 * Column-wise gravity: tiles in non-fixed cells drop to the lowest free non-fixed
 * cells of their column (skipping voids / stone / chocolate / ice-locked cells),
 * then empty top cells are refilled with new tiles spawning above the board.
 * Mutates the board; returns fall records.
 */
export function applyGravity(board: Board, ctx: RefillCtx): CascadeStep['falls'] {
  const falls: CascadeStep['falls'] = [];
  const rows = board.length;
  const cols = board[0]?.length ?? 0;
  for (let c = 0; c < cols; c++) {
    const slots: number[] = []; // bottom -> top
    for (let r = rows - 1; r >= 0; r--) if (!isFixed(board[r][c])) slots.push(r);
    if (!slots.length) continue;
    const tiles: { tile: Tile; from: number }[] = [];
    for (const r of slots) {
      const t = board[r][c].tile;
      if (t) tiles.push({ tile: t, from: r });
    }
    if (tiles.length === slots.length) continue; // column already full
    for (let i = 0; i < tiles.length; i++) {
      const to = slots[i];
      board[to][c].tile = tiles[i].tile;
      if (to !== tiles[i].from) falls.push({ id: tiles[i].tile.id, from: { r: tiles[i].from, c }, to: { r: to, c } });
    }
    const missing = slots.length - tiles.length;
    // slots[tiles.length .. end] are the empty ones, from lower to upper.
    for (let i = tiles.length; i < slots.length; i++) {
      const to = slots[i];
      let tile: Tile;
      const canIngredient =
        ctx.ingredientsToSpawn > 0 && ctx.ingredientsOnBoard < ctx.maxIngredientsOnBoard && slots.length >= 3;
      if (canIngredient && i === slots.length - 1 && ctx.rng.chance(0.3)) {
        tile = { id: ctx.nextTileId++, color: null, special: 'none', ingredient: true };
        ctx.ingredientsToSpawn--;
        ctx.ingredientsOnBoard++;
      } else {
        tile = newTile(ctx, ctx.rng.pick(ctx.colors));
      }
      board[to][c].tile = tile;
      // the upper-most empty slot spawns from row -1, the next from -2, etc.
      const k = slots.length - 1 - i; // 0 for top-most
      falls.push({ id: tile.id, from: { r: -(missing - k), c }, to: { r: to, c } });
    }
  }
  return falls;
}
