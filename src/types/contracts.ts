/**
 * SHARED CONTRACTS — every module codes against these types.
 * Do not change existing fields without updating all consumers.
 */

// ---------- Board / engine ----------
export type CandyColor = 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple';
export const ALL_COLORS: CandyColor[] = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'];

/** lineH clears row, lineV clears column, bomb clears 3x3 (5x5 combo), rainbow clears all of one color. */
export type SpecialType = 'none' | 'lineH' | 'lineV' | 'bomb' | 'rainbow';

export interface Tile {
  id: number; // unique, stable across moves (used as React key for animation)
  color: CandyColor | null; // null only for rainbow / ingredient
  special: SpecialType;
  ingredient?: boolean; // "cherry/nut" that must drop to bottom row
}

export type Blocker =
  | 'none'
  | 'jelly' // clear by matching on top
  | 'jelly2' // double jelly
  | 'ice' // tile frozen; matching clears ice first
  | 'ice2'
  | 'chocolate' // spreads if not destroyed each move
  | 'stone'; // indestructible-ish obstacle: 1 adjacent hit removes it

export interface Cell {
  void: boolean; // true = no cell (board shape hole)
  blocker: Blocker;
  tile: Tile | null;
}

export type Board = Cell[][]; // board[row][col]

export interface Pos {
  r: number;
  c: number;
}

export type Objective =
  | { kind: 'score'; target: number }
  | { kind: 'jelly'; target: number } // clear all jelly
  | { kind: 'collect'; color: CandyColor; target: number }
  | { kind: 'ingredients'; target: number }
  | { kind: 'ice'; target: number }
  | { kind: 'chocolate'; target: number };

export interface LevelConfig {
  id: number; // 1-based
  seed: number;
  rows: number; // 7..9
  cols: number; // 7..9
  moves: number;
  colorCount: number; // 4..6
  objectives: Objective[];
  starThresholds: [number, number, number];
  /** initial layout: same dims as board, describes voids + blockers */
  layout: { void: boolean; blocker: Blocker }[][];
  ingredientCount: number;
  difficulty: 'easy' | 'medium' | 'hard' | 'superhard';
  episode: number; // groups of 15 levels, used for map theming
}

export const TOTAL_LEVELS = 5000;

export interface ObjectiveProgress {
  objective: Objective;
  current: number;
  done: boolean;
}

export interface GameState {
  level: LevelConfig;
  board: Board;
  score: number;
  movesLeft: number;
  progress: ObjectiveProgress[];
  status: 'playing' | 'won' | 'lost';
  stars: 0 | 1 | 2 | 3;
  rngState: number;
  nextTileId: number;
}

/** One animation step produced by a move; UI animates steps sequentially. */
export interface CascadeStep {
  cleared: Pos[]; // cells whose tiles are removed this step
  created: { pos: Pos; tile: Tile }[]; // specials created this step
  /** tile moves due to gravity: tile id from -> to. from.r may be negative for new tiles spawning above */
  falls: { id: number; from: Pos; to: Pos }[];
  boardAfter: Board;
  scoreGained: number;
  combo: number; // 1-based cascade index, used for "Sweet!/Tasty!/Divine!" style callouts
}

export interface SwapResult {
  valid: boolean; // false = no match, UI should animate swap-back, no move consumed
  steps: CascadeStep[];
  state: GameState; // final state after all cascades (+ reshuffle if no moves)
  reshuffled: boolean;
}

// ---------- Boosters / economy ----------
export type BoosterId =
  | 'hammer' // in-game: destroy one tile
  | 'shuffle' // in-game: reshuffle board
  | 'swapAny' // in-game: free swap of two adjacent tiles even without match
  | 'plusFive' // in-game: +5 moves
  | 'startBomb' // pre-game: place a bomb special at start
  | 'startLine' // pre-game: place 2 line specials at start
  | 'startRainbow'; // pre-game: place a rainbow at start

export const BOOSTER_INFO: Record<BoosterId, { name: string; emoji: string; desc: string; price: number; inGame: boolean }> = {
  hammer: { name: 'Lollipop Hammer', emoji: '🍭', desc: 'Smash any single candy', price: 120, inGame: true },
  shuffle: { name: 'Shuffle', emoji: '🔀', desc: 'Mix up the whole board', price: 90, inGame: true },
  swapAny: { name: 'Free Swap', emoji: '🤚', desc: 'Swap any two neighbours', price: 150, inGame: true },
  plusFive: { name: '+5 Moves', emoji: '➕', desc: 'Five extra moves', price: 200, inGame: true },
  startBomb: { name: 'Bomb Start', emoji: '💣', desc: 'Start with a bomb candy', price: 100, inGame: false },
  startLine: { name: 'Stripe Start', emoji: '⚡', desc: 'Start with 2 striped candies', price: 100, inGame: false },
  startRainbow: { name: 'Rainbow Start', emoji: '🌈', desc: 'Start with a rainbow orb', price: 180, inGame: false },
};

export const MAX_LIVES = 5;
export const LIFE_REGEN_MS = 30 * 60 * 1000;

// ---------- Ads ----------
export type AdPlacement =
  | 'level_complete' // interstitial after win
  | 'level_fail' // interstitial after loss
  | 'map_return' // interstitial when returning to map
  | 'rewarded_extra_moves' // rewarded: +5 moves on fail
  | 'rewarded_life' // rewarded: +1 life
  | 'rewarded_double_coins' // rewarded: double level reward
  | 'rewarded_booster' // rewarded: progress toward booster unlock
  | 'rewarded_spin' // rewarded: extra spin
  | 'rewarded_minigame' // rewarded: minigame entry / retry
  | 'rewarded_daily_double'; // rewarded: double daily reward
