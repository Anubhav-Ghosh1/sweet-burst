import type { Board, CandyColor, Pos, SpecialType } from '../types/contracts';
import { isIce, isSwappable, matchColor } from './board';

export interface Run {
  cells: Pos[];
  dir: 'h' | 'v';
}

export interface MatchGroup {
  color: CandyColor;
  cells: Pos[];
  runs: Run[];
  /** special to create from this group ('none' for plain 3-match) */
  special: SpecialType;
}

/** All horizontal and vertical runs of >= 3 same-coloured matchable tiles. */
export function findRuns(board: Board): Run[] {
  const runs: Run[] = [];
  const rows = board.length;
  const cols = board[0]?.length ?? 0;
  for (let r = 0; r < rows; r++) {
    let c = 0;
    while (c < cols) {
      const col = matchColor(board[r][c]);
      let e = c + 1;
      if (col) while (e < cols && matchColor(board[r][e]) === col) e++;
      if (col && e - c >= 3) {
        const cells: Pos[] = [];
        for (let k = c; k < e; k++) cells.push({ r, c: k });
        runs.push({ cells, dir: 'h' });
      }
      c = e;
    }
  }
  for (let c = 0; c < cols; c++) {
    let r = 0;
    while (r < rows) {
      const col = matchColor(board[r][c]);
      let e = r + 1;
      if (col) while (e < rows && matchColor(board[e][c]) === col) e++;
      if (col && e - r >= 3) {
        const cells: Pos[] = [];
        for (let k = r; k < e; k++) cells.push({ r: k, c });
        runs.push({ cells, dir: 'v' });
      }
      r = e;
    }
  }
  return runs;
}

export function hasAnyMatch(board: Board): boolean {
  return findRuns(board).length > 0;
}

/** Groups runs sharing cells, and decides which special each group produces. */
export function findMatchGroups(board: Board): MatchGroup[] {
  const runs = findRuns(board);
  if (!runs.length) return [];
  const cols = board[0].length;
  const parent = runs.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const owner = new Map<number, number>();
  runs.forEach((run, i) => {
    for (const p of run.cells) {
      const k = p.r * cols + p.c;
      const o = owner.get(k);
      if (o === undefined) owner.set(k, i);
      else parent[find(i)] = find(o);
    }
  });
  const byRoot = new Map<number, Run[]>();
  runs.forEach((run, i) => {
    const root = find(i);
    const list = byRoot.get(root);
    if (list) list.push(run);
    else byRoot.set(root, [run]);
  });
  const groups: MatchGroup[] = [];
  for (const groupRuns of byRoot.values()) {
    const seen = new Set<number>();
    const cells: Pos[] = [];
    for (const run of groupRuns)
      for (const p of run.cells) {
        const k = p.r * cols + p.c;
        if (!seen.has(k)) {
          seen.add(k);
          cells.push(p);
        }
      }
    const first = groupRuns[0].cells[0];
    const color = matchColor(board[first.r][first.c]) as CandyColor;
    const maxLen = Math.max(...groupRuns.map((r) => r.cells.length));
    const hasH = groupRuns.some((r) => r.dir === 'h');
    const hasV = groupRuns.some((r) => r.dir === 'v');
    let special: SpecialType = 'none';
    if (maxLen >= 5) special = 'rainbow';
    else if (hasH && hasV) special = 'bomb';
    else if (maxLen === 4) {
      // genre convention: horizontal 4-match -> vertical stripe, vertical 4-match -> horizontal stripe
      const long = groupRuns.find((r) => r.cells.length === 4)!;
      special = long.dir === 'h' ? 'lineV' : 'lineH';
    }
    groups.push({ color, cells, runs: groupRuns, special });
  }
  return groups;
}

/** Choose where a group's special is placed. Returns null when no valid cell. */
export function specialPlacement(board: Board, g: MatchGroup, preferred: Pos[]): Pos | null {
  const ok = (p: Pos) => !isIce(board[p.r][p.c]);
  for (const pr of preferred) {
    if (g.cells.some((p) => p.r === pr.r && p.c === pr.c) && ok(pr)) return pr;
  }
  const candidates: Pos[] = [];
  if (g.special === 'bomb') {
    // intersection of a horizontal and vertical run
    const h = g.runs.filter((r) => r.dir === 'h');
    const v = g.runs.filter((r) => r.dir === 'v');
    for (const hr of h)
      for (const vr of v)
        for (const p of hr.cells) if (vr.cells.some((q) => q.r === p.r && q.c === p.c)) candidates.push(p);
  }
  const longest = g.runs.reduce((a, b) => (b.cells.length > a.cells.length ? b : a));
  const mid = Math.floor((longest.cells.length - 1) / 2);
  candidates.push(longest.cells[mid]);
  candidates.push(...longest.cells);
  candidates.push(...g.cells);
  for (const p of candidates) if (ok(p)) return p;
  return null;
}

function runThrough(get: (r: number, c: number) => CandyColor | null, rows: number, cols: number, r: number, c: number): boolean {
  const col = get(r, c);
  if (!col) return false;
  let n = 1;
  for (let k = c - 1; k >= 0 && get(r, k) === col; k--) n++;
  for (let k = c + 1; k < cols && get(r, k) === col; k++) n++;
  if (n >= 3) return true;
  n = 1;
  for (let k = r - 1; k >= 0 && get(k, c) === col; k--) n++;
  for (let k = r + 1; k < rows && get(k, c) === col; k++) n++;
  return n >= 3;
}

/** Would swapping a and b (adjacent) be a valid move? Does not mutate the board. */
export function isValidSwap(board: Board, a: Pos, b: Pos): boolean {
  const ca = board[a.r][a.c];
  const cb = board[b.r][b.c];
  if (!isSwappable(ca) || !isSwappable(cb)) return false;
  const ta = ca.tile!;
  const tb = cb.tile!;
  if (ta.special !== 'none' && tb.special !== 'none') return true;
  if (ta.special === 'rainbow' && !tb.ingredient) return true;
  if (tb.special === 'rainbow' && !ta.ingredient) return true;
  const get = (r: number, c: number): CandyColor | null => {
    if (r === a.r && c === a.c) return matchColor(cb);
    if (r === b.r && c === b.c) return matchColor(ca);
    return matchColor(board[r][c]);
  };
  const rows = board.length;
  const cols = board[0].length;
  return runThrough(get, rows, cols, a.r, a.c) || runThrough(get, rows, cols, b.r, b.c);
}

export function findHintOnBoard(board: Board): [Pos, Pos] | null {
  const rows = board.length;
  const cols = board[0]?.length ?? 0;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const a = { r, c };
      if (c + 1 < cols && isValidSwap(board, a, { r, c: c + 1 })) return [a, { r, c: c + 1 }];
      if (r + 1 < rows && isValidSwap(board, a, { r: r + 1, c })) return [a, { r: r + 1, c }];
    }
  return null;
}

export function hasValidMove(board: Board): boolean {
  return findHintOnBoard(board) !== null;
}
