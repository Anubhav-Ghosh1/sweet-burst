import type {
  Board,
  BoosterId,
  CandyColor,
  CascadeStep,
  Cell,
  GameState,
  LevelConfig,
  ObjectiveProgress,
  Pos,
  SpecialType,
  SwapResult,
  Tile,
} from '../types/contracts';
import {
  cloneBoard,
  cloneTile,
  countIngredients,
  exitRow,
  inBounds,
  isAdjacent,
  isFixed,
  isIce,
  isSolid,
  isSwappable,
  levelColors,
  safeColor,
} from './board';
import { applyGravity, RefillCtx } from './gravity';
import { findHintOnBoard, findMatchGroups, hasAnyMatch, hasValidMove, MatchGroup, specialPlacement } from './match';
import { Rng, seedRng } from './rng';
import { activationArea, colorCells, comboArea, comboKind } from './specials';

// ---------------------------------------------------------------- scoring

export const SCORE = {
  tile: 60,
  special: { lineH: 120, lineV: 120, bomb: 200, rainbow: 300, none: 0 } as Record<SpecialType, number>,
  activation: 100,
  jelly: 100,
  ice: 100,
  blocker: 50,
  ingredient: 1000,
};

/** Max number of moves converted into stripes during the end-of-level sugar rush. */
const SUGAR_RUSH_MAX = 25;
const MAX_CASCADES = 120;
/** Combo multiplier cap for tile / special-creation score. */
const MAX_MULTIPLIER = 5;

type HitKind = 'match' | 'blast';
interface Hit {
  pos: Pos;
  kind: HitKind;
}

interface Counters {
  collect: Partial<Record<CandyColor, number>>;
  jelly: number; // jelly cells fully cleared
  ice: number; // ice cells fully cleared
  chocolate: number; // chocolate cells destroyed
  ingredients: number; // ingredients collected
}

const key = (p: Pos, cols: number) => p.r * cols + p.c;
const DIRS: Pos[] = [
  { r: -1, c: 0 },
  { r: 1, c: 0 },
  { r: 0, c: -1 },
  { r: 0, c: 1 },
];

function ingredientTarget(level: LevelConfig): number {
  for (const o of level.objectives) if (o.kind === 'ingredients') return o.target;
  return 0;
}

function plainTilePositions(board: Board): Pos[] {
  const out: Pos[] = [];
  for (let r = 0; r < board.length; r++)
    for (let c = 0; c < board[0].length; c++) {
      const cell = board[r][c];
      if (isSwappable(cell) && cell.tile!.special === 'none' && !cell.tile!.ingredient && cell.tile!.color) out.push({ r, c });
    }
  return out;
}

// ---------------------------------------------------------------- resolver

/** Mutable working context for a single player action. */
class Resolver {
  board: Board;
  rng: Rng;
  refill: RefillCtx;
  steps: CascadeStep[] = [];
  combo = 0;
  score: number;
  counters: Counters = { collect: {}, jelly: 0, ice: 0, chocolate: 0, ingredients: 0 };
  readonly cols: number;

  constructor(public state: GameState) {
    this.board = cloneBoard(state.board);
    this.cols = this.board[0]?.length ?? 0;
    this.rng = new Rng(state.rngState);
    this.score = state.score;
    const ingTarget = ingredientTarget(state.level);
    const collected = state.progress.find((p) => p.objective.kind === 'ingredients')?.current ?? 0;
    const onBoard = countIngredients(this.board);
    this.refill = {
      rng: this.rng,
      nextTileId: state.nextTileId,
      colors: levelColors(state.level),
      ingredientsToSpawn: Math.max(0, ingTarget - collected - onBoard),
      ingredientsOnBoard: onBoard,
      maxIngredientsOnBoard: Math.min(2, ingTarget),
    };
  }

  private snapshot(): Board {
    return cloneBoard(this.board);
  }

  private damageBlocker(cell: Cell): number {
    if (cell.blocker === 'stone') {
      cell.blocker = 'none';
      return SCORE.blocker;
    }
    if (cell.blocker === 'chocolate') {
      cell.blocker = 'none';
      this.counters.chocolate++;
      return SCORE.blocker;
    }
    return 0;
  }

  /** Resolve one cascade step: hits (with chain activations), special creation, gravity. */
  step(hits: Hit[], creates: { pos: Pos; tile: Tile }[], collect: Pos[], consumed: Set<number>): void {
    this.combo++;
    const combo = this.combo;
    const mult = Math.min(combo, MAX_MULTIPLIER);
    const board = this.board;
    const cols = this.cols;
    const visited = new Set<number>();
    const cleared: Pos[] = [];
    const matchCells: Pos[] = [];
    let gained = 0;

    for (const p of collect) {
      const cell = board[p.r][p.c];
      if (cell.tile?.ingredient) {
        cell.tile = null;
        cleared.push(p);
        visited.add(key(p, cols));
        this.counters.ingredients++;
        this.refill.ingredientsOnBoard--;
        gained += SCORE.ingredient;
      }
    }

    const queue: Hit[] = hits.slice();
    for (let qi = 0; qi < queue.length; qi++) {
      const { pos, kind } = queue[qi];
      if (!inBounds(board, pos)) continue;
      const k = key(pos, cols);
      if (visited.has(k)) continue;
      visited.add(k);
      const cell = board[pos.r][pos.c];
      if (cell.void) continue;
      if (cell.blocker === 'stone' || cell.blocker === 'chocolate') {
        if (kind === 'blast') gained += this.damageBlocker(cell);
        continue;
      }
      const tile = cell.tile;
      if (!tile) continue;
      if (kind === 'match') matchCells.push(pos);
      if (isIce(cell)) {
        if (cell.blocker === 'ice2') cell.blocker = 'ice';
        else {
          cell.blocker = 'none';
          this.counters.ice++;
        }
        gained += SCORE.ice;
        continue; // tile stays, now (maybe) unfrozen
      }
      if (tile.ingredient) continue; // ingredients are never destroyed
      cell.tile = null;
      cleared.push(pos);
      gained += SCORE.tile * mult;
      if (tile.color) this.counters.collect[tile.color] = (this.counters.collect[tile.color] ?? 0) + 1;
      if (cell.blocker === 'jelly2') {
        cell.blocker = 'jelly';
        gained += SCORE.jelly;
      } else if (cell.blocker === 'jelly') {
        cell.blocker = 'none';
        this.counters.jelly++;
        gained += SCORE.jelly;
      }
      if (tile.special !== 'none' && !consumed.has(tile.id)) {
        gained += SCORE.activation;
        for (const p of activationArea(board, pos, tile)) queue.push({ pos: p, kind: 'blast' });
      }
    }

    // matches damage adjacent stone / chocolate
    for (const p of matchCells) {
      for (const d of DIRS) {
        const q = { r: p.r + d.r, c: p.c + d.c };
        if (!inBounds(board, q)) continue;
        gained += this.damageBlocker(board[q.r][q.c]);
      }
    }

    const created: CascadeStep['created'] = [];
    for (const cr of creates) {
      const cell = board[cr.pos.r][cr.pos.c];
      if (isFixed(cell)) continue;
      cell.tile = cr.tile;
      created.push({ pos: cr.pos, tile: cloneTile(cr.tile) });
      gained += SCORE.special[cr.tile.special] * mult;
    }

    const falls = applyGravity(board, this.refill);
    this.score += gained;
    this.steps.push({ cleared, created, falls, boardAfter: this.snapshot(), scoreGained: gained, combo });
  }

  private ingredientExits(): Pos[] {
    const out: Pos[] = [];
    for (let c = 0; c < this.cols; c++) {
      const r = exitRow(this.board, c);
      if (r >= 0 && this.board[r][c].tile?.ingredient) out.push({ r, c });
    }
    return out;
  }

  createsFor(groups: MatchGroup[], preferred: Pos[]): { pos: Pos; tile: Tile }[] {
    const out: { pos: Pos; tile: Tile }[] = [];
    for (const g of groups) {
      if (g.special === 'none') continue;
      const pos = specialPlacement(this.board, g, preferred);
      if (!pos) continue;
      out.push({
        pos,
        tile: { id: this.refill.nextTileId++, color: g.special === 'rainbow' ? null : g.color, special: g.special },
      });
    }
    return out;
  }

  /** Run a first step then keep cascading until the board is stable. */
  cascade(hits: Hit[], creates: { pos: Pos; tile: Tile }[], consumed: Set<number>): void {
    this.step(hits, creates, [], consumed);
    for (let guard = 0; guard < MAX_CASCADES; guard++) {
      const groups = findMatchGroups(this.board);
      const exits = this.ingredientExits();
      if (!groups.length && !exits.length) break;
      const mHits: Hit[] = [];
      for (const g of groups) for (const p of g.cells) mHits.push({ pos: p, kind: 'match' });
      this.step(mHits, this.createsFor(groups, []), exits, new Set());
    }
  }

  /** Spread chocolate onto one adjacent plain tile. Returns true if spread. */
  spreadChocolate(): boolean {
    const board = this.board;
    const cands: Pos[] = [];
    const seen = new Set<number>();
    for (let r = 0; r < board.length; r++)
      for (let c = 0; c < this.cols; c++) {
        if (board[r][c].blocker !== 'chocolate' || board[r][c].void) continue;
        for (const d of DIRS) {
          const q = { r: r + d.r, c: c + d.c };
          if (!inBounds(board, q)) continue;
          const cell = board[q.r][q.c];
          const t = cell.tile;
          if (cell.void || cell.blocker !== 'none' || !t || t.special !== 'none' || t.ingredient) continue;
          const k = key(q, this.cols);
          if (!seen.has(k)) {
            seen.add(k);
            cands.push(q);
          }
        }
      }
    if (!cands.length) return false;
    const p = this.rng.pick(cands);
    board[p.r][p.c].blocker = 'chocolate';
    board[p.r][p.c].tile = null;
    this.steps.push({
      cleared: [],
      created: [],
      falls: [],
      boardAfter: this.snapshot(),
      scoreGained: 0,
      combo: Math.max(1, this.combo),
    });
    return true;
  }

  /** End-of-level bonus: remaining moves become stripes and fire, then leftover specials fire. */
  sugarRush(moves: number): void {
    const n = Math.min(moves, SUGAR_RUSH_MAX);
    if (n > 0) {
      const plain = this.rng.shuffle(plainTilePositions(this.board)).slice(0, n);
      if (plain.length) {
        const created: CascadeStep['created'] = [];
        for (const p of plain) {
          const t = this.board[p.r][p.c].tile!;
          t.special = this.rng.chance(0.5) ? 'lineH' : 'lineV';
          created.push({ pos: p, tile: cloneTile(t) });
        }
        this.combo++;
        this.steps.push({
          cleared: [],
          created,
          falls: [],
          boardAfter: this.snapshot(),
          scoreGained: 0,
          combo: this.combo,
        });
        this.combo = 0;
        this.cascade(
          plain.map((p) => ({ pos: p, kind: 'blast' as const })),
          [],
          new Set(),
        );
      }
    }
    for (let guard = 0; guard < 10; guard++) {
      const specials: Hit[] = [];
      for (let r = 0; r < this.board.length; r++)
        for (let c = 0; c < this.cols; c++) {
          const t = this.board[r][c].tile;
          if (t && t.special !== 'none' && !this.board[r][c].void) specials.push({ pos: { r, c }, kind: 'blast' });
        }
      if (!specials.length) break;
      this.combo = 0;
      this.cascade(specials, [], new Set());
    }
  }
}

// ---------------------------------------------------------------- shuffle / board setup

function tryForceMove(board: Board, colors: CandyColor[]): boolean {
  const rows = board.length;
  const cols = board[0].length;
  const plain = (r: number, c: number) => {
    if (r < 0 || c < 0 || r >= rows || c >= cols) return false;
    const cell = board[r][c];
    return isSwappable(cell) && cell.tile!.special === 'none' && !cell.tile!.ingredient;
  };
  // pattern: X X _ with an X diagonal to the gap (horizontal and vertical variants)
  const patterns: Pos[][] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      for (const dr of [1, -1]) patterns.push([{ r, c }, { r, c: c + 1 }, { r, c: c + 2 }, { r: r + dr, c: c + 2 }]);
      for (const dc of [1, -1]) patterns.push([{ r, c }, { r: r + 1, c }, { r: r + 2, c }, { r: r + 2, c: c + dc }]);
    }
  for (const [p1, p2, gap, d] of patterns) {
    if (!plain(p1.r, p1.c) || !plain(p2.r, p2.c) || !plain(gap.r, gap.c) || !plain(d.r, d.c)) continue;
    const saved = [p1, p2, gap, d].map((p) => board[p.r][p.c].tile!.color);
    for (const x of colors) {
      const y = colors.find((cc) => cc !== x)!;
      board[p1.r][p1.c].tile!.color = x;
      board[p2.r][p2.c].tile!.color = x;
      board[d.r][d.c].tile!.color = x;
      board[gap.r][gap.c].tile!.color = saved[2] !== x ? saved[2] : y;
      if (!hasAnyMatch(board) && hasValidMove(board)) return true;
    }
    [p1, p2, gap, d].forEach((p, i) => (board[p.r][p.c].tile!.color = saved[i]));
  }
  return false;
}

/** Rearranges movable tiles so there is no match and at least one move. Mutates. */
export function shuffleBoardInPlace(board: Board, colors: CandyColor[], rng: Rng): boolean {
  const positions: Pos[] = [];
  for (let r = 0; r < board.length; r++)
    for (let c = 0; c < board[0].length; c++) {
      const cell = board[r][c];
      if (isSwappable(cell) && !cell.tile!.ingredient) positions.push({ r, c });
    }
  const tiles = positions.map((p) => board[p.r][p.c].tile!);
  for (let attempt = 0; attempt < 30; attempt++) {
    rng.shuffle(tiles);
    positions.forEach((p, i) => (board[p.r][p.c].tile = tiles[i]));
    if (!hasAnyMatch(board) && hasValidMove(board)) return true;
  }
  const plain = positions.filter((p) => board[p.r][p.c].tile!.special === 'none');
  for (let attempt = 0; attempt < 30; attempt++) {
    for (const p of plain) board[p.r][p.c].tile!.color = null;
    for (const p of plain) board[p.r][p.c].tile!.color = safeColor(board, p.r, p.c, colors, rng);
    if (!hasAnyMatch(board) && hasValidMove(board)) return true;
  }
  return tryForceMove(board, colors);
}

function buildInitialBoard(level: LevelConfig, rng: Rng, startId: number): { board: Board; nextId: number } {
  const colors = levelColors(level);
  let nextId = startId;
  let board: Board = [];
  const ingTarget = ingredientTarget(level);
  const initialIngredients = Math.min(ingTarget, 2);
  for (let attempt = 0; attempt < 60; attempt++) {
    nextId = startId;
    board = level.layout.map((row) =>
      row.map((l) => ({ void: l.void, blocker: l.void ? 'none' : l.blocker, tile: null }) as Cell),
    );
    for (let r = 0; r < level.rows; r++)
      for (let c = 0; c < level.cols; c++) {
        const cell = board[r][c];
        if (isSolid(cell)) continue;
        cell.tile = { id: nextId++, color: safeColor(board, r, c, colors, rng), special: 'none' };
      }
    // ingredients: top movable cell of distinct tall-enough columns
    if (initialIngredients > 0) {
      const colsOk: number[] = [];
      for (let c = 0; c < level.cols; c++) {
        let n = 0;
        for (let r = 0; r < level.rows; r++) if (!isFixed(board[r][c])) n++;
        if (n >= 4) colsOk.push(c);
      }
      rng.shuffle(colsOk);
      for (const c of colsOk.slice(0, initialIngredients)) {
        for (let r = 0; r < level.rows; r++) {
          if (!isFixed(board[r][c])) {
            board[r][c].tile = { id: nextId++, color: null, special: 'none', ingredient: true };
            break;
          }
        }
      }
    }
    if (!hasAnyMatch(board) && hasValidMove(board)) return { board, nextId };
  }
  shuffleBoardInPlace(board, colors, rng);
  return { board, nextId };
}

function initialProgress(level: LevelConfig): ObjectiveProgress[] {
  return level.objectives.map((o) => ({ objective: o, current: 0, done: false }));
}

function starsFor(level: LevelConfig, score: number): 0 | 1 | 2 | 3 {
  const [a, b, c] = level.starThresholds;
  return score >= c ? 3 : score >= b ? 2 : score >= a ? 1 : 0;
}

// ---------------------------------------------------------------- public API

export function createGame(level: LevelConfig, opts?: { startBoosters?: BoosterId[] }): GameState {
  const rng = new Rng(seedRng(level.seed ^ 0x5eed1e55));
  const { board, nextId } = buildInitialBoard(level, rng, 1);
  let nextTileId = nextId;
  const boosters = opts?.startBoosters ?? [];
  const place = (special: SpecialType) => {
    const cands = plainTilePositions(board);
    if (!cands.length) return;
    const p = rng.pick(cands);
    const t = board[p.r][p.c].tile!;
    board[p.r][p.c].tile = {
      id: nextTileId++,
      color: special === 'rainbow' ? null : t.color,
      special,
    };
  };
  for (const b of boosters) {
    if (b === 'startBomb') place('bomb');
    else if (b === 'startLine') {
      place(rng.chance(0.5) ? 'lineH' : 'lineV');
      place(rng.chance(0.5) ? 'lineH' : 'lineV');
    } else if (b === 'startRainbow') place('rainbow');
  }
  return {
    level,
    board,
    score: 0,
    movesLeft: level.moves,
    progress: initialProgress(level),
    status: 'playing',
    stars: 0,
    rngState: rng.state,
    nextTileId,
  };
}

function invalid(state: GameState): SwapResult {
  return { valid: false, steps: [], state, reshuffled: false };
}

/** Apply counters, decide win/lose, sugar rush, reshuffle. */
function finish(res: Resolver, moveConsumed: boolean): SwapResult {
  const prev = res.state;
  let movesLeft = prev.movesLeft - (moveConsumed ? 1 : 0);
  if (moveConsumed && res.counters.chocolate === 0) res.spreadChocolate();

  const updateProgress = (): ObjectiveProgress[] =>
    prev.progress.map((p) => {
      const o = p.objective;
      let current = p.current;
      switch (o.kind) {
        case 'score':
          current = res.score;
          break;
        case 'jelly':
          current += res.counters.jelly;
          break;
        case 'ice':
          current += res.counters.ice;
          break;
        case 'chocolate':
          current += res.counters.chocolate;
          break;
        case 'ingredients':
          current += res.counters.ingredients;
          break;
        case 'collect':
          current += res.counters.collect[o.color] ?? 0;
          break;
      }
      current = Math.min(current, o.target);
      return { objective: o, current, done: current >= o.target };
    });

  let progress = updateProgress();
  let status: GameState['status'] = 'playing';
  let reshuffled = false;

  if (progress.every((p) => p.done)) {
    status = 'won';
    res.sugarRush(movesLeft);
    movesLeft = 0;
    progress = updateProgress();
  } else if (movesLeft <= 0) {
    status = 'lost';
  } else if (!hasValidMove(res.board)) {
    shuffleBoardInPlace(res.board, res.refill.colors, res.rng);
    reshuffled = true;
  }

  let stars = starsFor(prev.level, res.score);
  if (status === 'won' && stars === 0) stars = 1;
  if (status !== 'won') stars = 0;

  const state: GameState = {
    level: prev.level,
    board: cloneBoard(res.board),
    score: res.score,
    movesLeft,
    progress,
    status,
    stars,
    rngState: res.rng.state,
    nextTileId: res.refill.nextTileId,
  };
  return { valid: true, steps: res.steps, state, reshuffled };
}

export function trySwap(state: GameState, a: Pos, b: Pos, opts?: { free?: boolean }): SwapResult {
  if (state.status !== 'playing') return invalid(state);
  if (!inBounds(state.board, a) || !inBounds(state.board, b) || !isAdjacent(a, b)) return invalid(state);
  if (!isSwappable(state.board[a.r][a.c]) || !isSwappable(state.board[b.r][b.c])) return invalid(state);
  const free = !!opts?.free;

  const res = new Resolver(state);
  const board = res.board;
  const ta = board[a.r][a.c].tile!;
  const tb = board[b.r][b.c].tile!;
  const kind = comboKind(ta, tb);

  // perform swap: ta now at b, tb now at a
  board[a.r][a.c].tile = tb;
  board[b.r][b.c].tile = ta;

  if (kind) {
    const consumed = new Set<number>();
    let hits: Pos[] = [];
    if (kind === 'rainbowRainbow') {
      consumed.add(ta.id).add(tb.id);
      hits = comboArea(board, kind, b);
    } else if (kind === 'rainbowColor' || kind === 'rainbowLine' || kind === 'rainbowBomb') {
      const rainbowAtB = ta.special === 'rainbow';
      const rainbowPos = rainbowAtB ? b : a;
      const other = rainbowAtB ? tb : ta;
      const rainbow = rainbowAtB ? ta : tb;
      consumed.add(rainbow.id);
      const color = other.color!;
      const cells = colorCells(board, color);
      if (kind !== 'rainbowColor') {
        for (const p of cells) {
          const cell = board[p.r][p.c];
          if (isIce(cell) || !cell.tile) continue;
          cell.tile.special = kind === 'rainbowBomb' ? 'bomb' : res.rng.chance(0.5) ? 'lineH' : 'lineV';
        }
      }
      hits = [rainbowPos, ...cells];
    } else {
      consumed.add(ta.id).add(tb.id);
      hits = [a, b, ...comboArea(board, kind, b)];
    }
    res.cascade(
      hits.map((p) => ({ pos: p, kind: 'blast' as const })),
      [],
      consumed,
    );
    return finish(res, !free);
  }

  const groups = findMatchGroups(board);
  if (!groups.length) {
    if (!free) return invalid(state);
    return finish(res, false);
  }
  const hits: Hit[] = [];
  for (const g of groups) for (const p of g.cells) hits.push({ pos: p, kind: 'match' });
  res.cascade(hits, res.createsFor(groups, [b, a]), new Set());
  return finish(res, !free);
}

export function applyHammer(state: GameState, pos: Pos): SwapResult {
  if (state.status !== 'playing' || !inBounds(state.board, pos)) return invalid(state);
  const cell = state.board[pos.r][pos.c];
  if (cell.void) return invalid(state);
  const isBlock = cell.blocker === 'stone' || cell.blocker === 'chocolate';
  if (!isBlock && (!cell.tile || cell.tile.ingredient)) return invalid(state);
  const res = new Resolver(state);
  res.cascade([{ pos, kind: 'blast' }], [], new Set());
  return finish(res, false);
}

export function applyShuffle(state: GameState): GameState {
  const board = cloneBoard(state.board);
  const rng = new Rng(state.rngState);
  shuffleBoardInPlace(board, levelColors(state.level), rng);
  return { ...state, board, rngState: rng.state };
}

export function addMoves(state: GameState, n: number): GameState {
  return {
    ...state,
    movesLeft: state.movesLeft + n,
    status: state.status === 'lost' ? 'playing' : state.status,
  };
}

export function findHint(state: GameState): [Pos, Pos] | null {
  return findHintOnBoard(state.board);
}
