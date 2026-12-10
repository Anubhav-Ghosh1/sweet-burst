import type { Blocker, CandyColor, LevelConfig, Objective } from '../types/contracts';
import { ALL_COLORS, TOTAL_LEVELS } from '../types/contracts';
import { hashInt, Rng } from './rng';

export const LEVELS_PER_EPISODE = 15;

/** Level ids at which each mechanic is first introduced. */
export const UNLOCKS = {
  jelly: 6,
  collect: 11,
  ice: 21,
  ingredients: 31,
  chocolate: 51,
  stone: 71,
} as const;

type Mask = boolean[][]; // true = void

const EPISODE_NAMES = [
  'Marshmallow Meadow',
  'Toffee Tower',
  'Gumdrop Grove',
  'Caramel Canyon',
  'Bonbon Bay',
  'Licorice Lagoon',
  'Fudge Falls',
  'Praline Peaks',
  'Sherbet Shores',
  'Nougat Nook',
  'Butterscotch Bluffs',
  'Meringue Mountains',
  'Cocoa Cove',
  'Peppermint Plains',
  'Jellybean Jungle',
  'Honeycomb Hollow',
  'Sugarplum Springs',
  'Truffle Thicket',
  'Macaron Marsh',
  'Cotton Cloud Castle',
  'Brittle Bridge',
  'Sprinkle Summit',
  'Waffle Woods',
  'Lemon Drop Lake',
  'Cupcake Cliffs',
  'Maple Maze',
  'Taffy Tundra',
  'Pudding Plateau',
  'Frosting Fjord',
  'Candied Comet',
];

const THEMES: { bg: [string, string]; accent: string }[] = [
  { bg: ['#FFD1E8', '#FF8FC7'], accent: '#FF4FA3' },
  { bg: ['#FFE3B8', '#E89A4C'], accent: '#B85C1E' },
  { bg: ['#D6FFD8', '#6FD58A'], accent: '#2E9E55' },
  { bg: ['#FFE8C2', '#D98B3A'], accent: '#A85A12' },
  { bg: ['#C9F1FF', '#4FB3E8'], accent: '#1E7FB8' },
  { bg: ['#E0D4FF', '#7A5BD6'], accent: '#4B2FA8' },
  { bg: ['#F3D9C4', '#8A5A3C'], accent: '#5C351C' },
  { bg: ['#FFF1D6', '#E0B070'], accent: '#B07B2E' },
  { bg: ['#FFE0D1', '#FF9E7A'], accent: '#E8603A' },
  { bg: ['#F7F0E1', '#C9B48E'], accent: '#8C7444' },
  { bg: ['#FFF0B3', '#F2C14E'], accent: '#C48A12' },
  { bg: ['#FFFFFF', '#CFE3FF'], accent: '#6E9BE0' },
  { bg: ['#E8D3C2', '#6B4030'], accent: '#3E2218' },
  { bg: ['#E6FFF4', '#57C9A0'], accent: '#E8445A' },
  { bg: ['#DFFFC9', '#7FC64A'], accent: '#3F8A1C' },
  { bg: ['#FFF3C4', '#F5B82E'], accent: '#B5770A' },
  { bg: ['#F1D6FF', '#B06AD9'], accent: '#7A2FA8' },
  { bg: ['#E5D2C7', '#7D5240'], accent: '#4A2A1E' },
  { bg: ['#FFE1F0', '#C6E8FF'], accent: '#E06AA8' },
  { bg: ['#F4F0FF', '#B9C7FF'], accent: '#7C8CE8' },
  { bg: ['#FFE9C9', '#D9A15B'], accent: '#9C6420' },
  { bg: ['#FFE5FB', '#8FD0FF'], accent: '#FF5FB0' },
  { bg: ['#FFF0D2', '#D9A066'], accent: '#8F5A28' },
  { bg: ['#FFFBD1', '#F0E060'], accent: '#C8A800' },
  { bg: ['#FFE0EC', '#F59AB8'], accent: '#C8457A' },
  { bg: ['#FFE6CC', '#C77A3A'], accent: '#8A4A16' },
  { bg: ['#E0F7FF', '#9BD3F0'], accent: '#3B8DC0' },
  { bg: ['#FFF6E5', '#E9C99A'], accent: '#B48A4E' },
  { bg: ['#EAF6FF', '#8FB8E8'], accent: '#3F6FB8' },
  { bg: ['#2B1B4D', '#7A4FD6'], accent: '#FFD24F' },
];

export function getEpisodeName(episode: number): string {
  const i = (((episode - 1) % EPISODE_NAMES.length) + EPISODE_NAMES.length) % EPISODE_NAMES.length;
  const lap = Math.floor((episode - 1) / EPISODE_NAMES.length);
  return lap > 0 ? `${EPISODE_NAMES[i]} ${toRoman(lap + 1)}` : EPISODE_NAMES[i];
}

export function getEpisodeTheme(episode: number): { bg: [string, string]; accent: string } {
  const i = (((episode - 1) % THEMES.length) + THEMES.length) % THEMES.length;
  const t = THEMES[i];
  return { bg: [t.bg[0], t.bg[1]], accent: t.accent };
}

export function getEpisode(levelId: number): number {
  return Math.floor((levelId - 1) / LEVELS_PER_EPISODE) + 1;
}

function toRoman(n: number): string {
  const map: [number, string][] = [
    [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
    [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let out = '';
  for (const [v, s] of map) while (n >= v) {
    out += s;
    n -= v;
  }
  return out;
}

// ---------------------------------------------------------------- masks

function emptyMask(rows: number, cols: number): Mask {
  return Array.from({ length: rows }, () => new Array<boolean>(cols).fill(false));
}

function mirror(m: Mask, vertical: boolean): void {
  const rows = m.length;
  const cols = m[0].length;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      if (m[r][c]) {
        m[r][cols - 1 - c] = true;
        if (vertical) m[rows - 1 - r][c] = true;
        if (vertical) m[rows - 1 - r][cols - 1 - c] = true;
      }
    }
}

type Template = (rows: number, cols: number, rng: Rng) => Mask;

const TEMPLATES: Template[] = [
  // corners cut
  (rows, cols, rng) => {
    const m = emptyMask(rows, cols);
    m[0][0] = true;
    if (rng.chance(0.5)) {
      m[0][1] = true;
      m[1][0] = true;
    }
    mirror(m, true);
    return m;
  },
  // centre hole
  (rows, cols) => {
    const m = emptyMask(rows, cols);
    const r = Math.floor(rows / 2);
    const c = Math.floor(cols / 2);
    m[r][c] = true;
    if (rows % 2 === 0) m[r - 1][c] = true;
    if (cols % 2 === 0) m[r][c - 1] = true;
    if (rows % 2 === 0 && cols % 2 === 0) m[r - 1][c - 1] = true;
    return m;
  },
  // plus / cross: 2x2 corner blocks removed
  (rows, cols) => {
    const m = emptyMask(rows, cols);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) m[r][c] = true;
    mirror(m, true);
    return m;
  },
  // diamond-ish
  (rows, cols) => {
    const m = emptyMask(rows, cols);
    m[0][0] = m[0][1] = m[1][0] = true;
    m[0][2] = cols >= 9;
    m[2][0] = rows >= 9;
    mirror(m, true);
    return m;
  },
  // hourglass: pinched sides in the middle
  (rows, cols) => {
    const m = emptyMask(rows, cols);
    const mid = Math.floor(rows / 2);
    m[mid][0] = true;
    if (rows % 2 === 0) m[mid - 1][0] = true;
    mirror(m, true);
    return m;
  },
  // top notch
  (rows, cols) => {
    const m = emptyMask(rows, cols);
    const c = Math.floor(cols / 2);
    m[0][c] = true;
    if (cols % 2 === 0) m[0][c - 1] = true;
    m[0][0] = true;
    mirror(m, false);
    return m;
  },
  // twin holes
  (rows, cols, rng) => {
    const m = emptyMask(rows, cols);
    const r = rng.range(2, rows - 3);
    m[r][2] = true;
    mirror(m, rng.chance(0.5));
    return m;
  },
  // random symmetric
  (rows, cols, rng) => {
    const m = emptyMask(rows, cols);
    const both = rng.chance(0.5);
    const p = 0.08 + rng.next() * 0.1;
    const rLim = both ? Math.ceil(rows / 2) : rows;
    for (let r = 0; r < rLim; r++) for (let c = 0; c < Math.ceil(cols / 2); c++) if (rng.chance(p)) m[r][c] = true;
    mirror(m, both);
    return m;
  },
];

/** Every playable cell must sit on a potential 3-line, board must be connected and not too sparse. */
function validMask(m: Mask): boolean {
  const rows = m.length;
  const cols = m[0].length;
  let open = 0;
  let start: [number, number] | null = null;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      if (!m[r][c]) {
        open++;
        if (!start) start = [r, c];
      }
  if (!start || open < rows * cols * 0.72) return false;
  const ok = (r: number, c: number) => r >= 0 && c >= 0 && r < rows && c < cols && !m[r][c];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      if (m[r][c]) continue;
      let line = false;
      for (let k = -2; k <= 0 && !line; k++) {
        if (ok(r, c + k) && ok(r, c + k + 1) && ok(r, c + k + 2)) line = true;
        if (ok(r + k, c) && ok(r + k + 1, c) && ok(r + k + 2, c)) line = true;
      }
      if (!line) return false;
    }
  // every row / column has at least 3 open cells
  for (let r = 0; r < rows; r++) if (m[r].filter((v) => !v).length < 3) return false;
  for (let c = 0; c < cols; c++) {
    let n = 0;
    for (let r = 0; r < rows; r++) if (!m[r][c]) n++;
    if (n < 3) return false;
  }
  // connectivity
  const seen = new Set<number>([start[0] * cols + start[1]]);
  const stack = [start];
  while (stack.length) {
    const [r, c] = stack.pop()!;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = r + dr;
      const nc = c + dc;
      if (ok(nr, nc) && !seen.has(nr * cols + nc)) {
        seen.add(nr * cols + nc);
        stack.push([nr, nc]);
      }
    }
  }
  return seen.size === open;
}

function makeMask(id: number, rows: number, cols: number, rng: Rng): Mask {
  if (id <= 5) return emptyMask(rows, cols);
  if (rng.chance(0.25)) return emptyMask(rows, cols);
  for (let attempt = 0; attempt < 12; attempt++) {
    const t = id < 30 ? TEMPLATES[rng.int(TEMPLATES.length - 1)] : rng.pick(TEMPLATES);
    const m = t(rows, cols, rng);
    if (validMask(m)) return m;
  }
  return emptyMask(rows, cols);
}

// ---------------------------------------------------------------- helpers

function round(n: number, step: number): number {
  return Math.max(step, Math.round(n / step) * step);
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

/** Symmetric (left-right) selection of cells from candidates satisfying `ok`. */
function pickSymmetric(
  rows: number,
  cols: number,
  rng: Rng,
  want: number,
  ok: (r: number, c: number) => boolean,
): [number, number][] {
  const pairs: [number, number][][] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < Math.ceil(cols / 2); c++) {
      const mc = cols - 1 - c;
      if (!ok(r, c) || !ok(r, mc)) continue;
      pairs.push(mc === c ? [[r, c]] : [[r, c], [r, mc]]);
    }
  rng.shuffle(pairs);
  const out: [number, number][] = [];
  for (const p of pairs) {
    if (out.length >= want) break;
    out.push(...p);
  }
  return out;
}

/** Shape-y pattern for jelly / ice: band, ring, rows or random symmetric. */
function patternCells(
  rows: number,
  cols: number,
  rng: Rng,
  want: number,
  ok: (r: number, c: number) => boolean,
): [number, number][] {
  const style = rng.int(4);
  const prefer = (r: number, c: number): boolean => {
    switch (style) {
      case 0: // bottom band
        return r >= rows - Math.ceil(want / cols) - 1;
      case 1: // ring
        return r === 0 || c === 0 || r === rows - 1 || c === cols - 1;
      case 2: // centre block
        return Math.abs(r - (rows - 1) / 2) <= 2 && Math.abs(c - (cols - 1) / 2) <= 2;
      default:
        return true;
    }
  };
  const first = pickSymmetric(rows, cols, rng, want, (r, c) => ok(r, c) && prefer(r, c));
  if (first.length >= want) return first;
  const taken = new Set(first.map(([r, c]) => r * cols + c));
  const rest = pickSymmetric(rows, cols, rng, want - first.length, (r, c) => ok(r, c) && !taken.has(r * cols + c));
  return [...first, ...rest];
}

// ---------------------------------------------------------------- generator

type Kind = Objective['kind'];

function difficultyFor(id: number, rng: Rng): { diff: number; label: LevelConfig['difficulty'] } {
  if (id <= 5) return { diff: 0.02 * id, label: 'easy' };
  const k = (id - 1) % LEVELS_PER_EPISODE;
  const ep = getEpisode(id);
  const global = clamp(Math.log(id) / Math.log(1500), 0, 1);
  const saw = k / (LEVELS_PER_EPISODE - 1);
  let diff = 0.1 + 0.45 * global + 0.35 * saw * (0.5 + 0.5 * global) + (rng.next() - 0.5) * 0.1;
  diff = clamp(diff, 0, 0.95);
  const superhard = id >= 30 && ((k === LEVELS_PER_EPISODE - 1 && ep % 2 === 0) || (k >= 5 && rng.chance(0.03)));
  if (superhard) return { diff: Math.max(diff, 0.9), label: 'superhard' };
  return { diff, label: diff < 0.33 ? 'easy' : diff < 0.6 ? 'medium' : 'hard' };
}

function chooseKinds(id: number, rng: Rng): Kind[] {
  const intro: Record<number, Kind> = {
    [UNLOCKS.jelly]: 'jelly',
    [UNLOCKS.collect]: 'collect',
    [UNLOCKS.ice]: 'ice',
    [UNLOCKS.ingredients]: 'ingredients',
    [UNLOCKS.chocolate]: 'chocolate',
  };
  if (intro[id]) return [intro[id]];
  if (id < UNLOCKS.jelly) return ['score'];
  const pool: [Kind, number][] = [['score', id < 40 ? 3 : 2], ['jelly', 4]];
  if (id >= UNLOCKS.collect) pool.push(['collect', 3]);
  if (id >= UNLOCKS.ice) pool.push(['ice', 3]);
  if (id >= UNLOCKS.ingredients) pool.push(['ingredients', 3]);
  if (id >= UNLOCKS.chocolate) pool.push(['chocolate', 2]);
  const draw = (exclude: Kind[]): Kind => {
    const p = pool.filter(([k]) => !exclude.includes(k));
    const total = p.reduce((s, [, w]) => s + w, 0);
    let x = rng.next() * total;
    for (const [k, w] of p) {
      x -= w;
      if (x <= 0) return k;
    }
    return p[p.length - 1][0];
  };
  // a newly unlocked mechanic shows up often in the levels right after it is introduced
  for (const k of ['jelly', 'collect', 'ice', 'ingredients', 'chocolate'] as Kind[]) {
    const u = UNLOCKS[k as keyof typeof UNLOCKS];
    if (id > u && id < u + 5 && rng.chance(0.5)) return [k];
  }
  const primary = draw([]);
  const kinds: Kind[] = [primary];
  if (id > 60 && primary !== 'score' && rng.chance(0.3)) {
    const second = draw(['score', primary]);
    if (second !== primary) kinds.push(second);
  }
  return kinds;
}

export function generateLevel(id: number): LevelConfig {
  const levelId = clamp(Math.floor(id), 1, TOTAL_LEVELS);
  const seed = hashInt(levelId * 7919 + 17);
  const rng = new Rng(seed);
  const episode = getEpisode(levelId);
  const { diff, label } = difficultyFor(levelId, rng);

  // dimensions
  let rows: number;
  let cols: number;
  if (levelId <= 5) rows = cols = 7;
  else if (levelId <= 20) {
    rows = rng.range(7, 8);
    cols = rng.range(7, 8);
  } else {
    rows = rng.range(7, 9);
    cols = rng.range(7, 9);
  }

  // colours
  let colorCount = 4;
  if (levelId > 10) colorCount = diff > 0.45 || rng.chance(0.35) ? 5 : 4;
  if (levelId > 60 && (label === 'superhard' || (diff > 0.8 && rng.chance(0.3)))) colorCount = 6;
  // keep collect objectives reachable: palette is rotated by seed (see engine levelColors)
  const palette: CandyColor[] = [];
  for (let i = 0; i < colorCount; i++) palette.push(ALL_COLORS[(seed % ALL_COLORS.length + i) % ALL_COLORS.length]);

  const mask = makeMask(levelId, rows, cols, rng);
  const layout: { void: boolean; blocker: Blocker }[][] = mask.map((row) =>
    row.map((v) => ({ void: v, blocker: 'none' as Blocker })),
  );
  const isOpen = (r: number, c: number) => !layout[r][c].void;
  const isFree = (r: number, c: number) => isOpen(r, c) && layout[r][c].blocker === 'none';
  // lowest open cell of each column: must stay free so ingredients can exit and gravity always works
  const bottom: number[] = [];
  for (let c = 0; c < cols; c++) {
    let b = -1;
    for (let r = rows - 1; r >= 0; r--) if (isOpen(r, c)) {
      b = r;
      break;
    }
    bottom.push(b);
  }
  let openCount = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (isOpen(r, c)) openCount++;

  const kinds = chooseKinds(levelId, rng);
  const objectives: Objective[] = [];
  let ingredientCount = 0;
  let movesNeed = 0; // estimated moves required for an average player

  // stones (obstacles) first so other layers avoid them
  if (levelId >= UNLOCKS.stone && rng.chance(0.3 + diff * 0.3)) {
    const want = Math.round(2 + diff * 6);
    const cells = pickSymmetric(rows, cols, rng, want, (r, c) => isFree(r, c) && r !== bottom[c] && r > 0 && r < rows - 2);
    for (const [r, c] of cells) layout[r][c].blocker = 'stone';
  }

  for (const kind of kinds) {
    switch (kind) {
      case 'jelly': {
        const frac = 0.2 + diff * 0.45;
        const want = clamp(Math.round(openCount * frac), 6, Math.round(openCount * 0.7));
        const cells = patternCells(rows, cols, rng, want, (r, c) => isFree(r, c));
        const dbl = levelId > 40 ? diff * 0.5 : 0;
        for (const [r, c] of cells) layout[r][c].blocker = rng.chance(dbl) ? 'jelly2' : 'jelly';
        const layers = cells.reduce((s, [r, c]) => s + (layout[r][c].blocker === 'jelly2' ? 2 : 1), 0);
        objectives.push({ kind: 'jelly', target: cells.length });
        movesNeed += 6 + layers * 0.55;
        break;
      }
      case 'ice': {
        const frac = 0.15 + diff * 0.2;
        const want = clamp(Math.round(openCount * frac), 5, Math.round(openCount * 0.35));
        const cells = patternCells(rows, cols, rng, want, (r, c) => isFree(r, c) && r !== bottom[c]);
        const dbl = levelId > 45 ? diff * 0.4 : 0;
        for (const [r, c] of cells) layout[r][c].blocker = rng.chance(dbl) ? 'ice2' : 'ice';
        const layers = cells.reduce((s, [r, c]) => s + (layout[r][c].blocker === 'ice2' ? 2 : 1), 0);
        objectives.push({ kind: 'ice', target: cells.length });
        movesNeed += 7 + layers * 0.8;
        break;
      }
      case 'chocolate': {
        const want = Math.round(2 + diff * 6);
        const cells = pickSymmetric(rows, cols, rng, want, (r, c) => isFree(r, c) && r !== bottom[c] && r < rows - 1);
        for (const [r, c] of cells) layout[r][c].blocker = 'chocolate';
        if (cells.length) {
          objectives.push({ kind: 'chocolate', target: cells.length });
          movesNeed += 8 + cells.length * 1.3;
        }
        break;
      }
      case 'ingredients': {
        ingredientCount = clamp(1 + Math.round(diff * 3), 1, 4);
        objectives.push({ kind: 'ingredients', target: ingredientCount });
        movesNeed += 8 + ingredientCount * 7;
        break;
      }
      case 'collect': {
        const color = rng.pick(palette);
        const target = round(18 + diff * 40 + (colorCount - 4) * -4, 5);
        objectives.push({ kind: 'collect', color, target });
        movesNeed += 4 + target / (colorCount <= 4 ? 2.4 : 2.0);
        break;
      }
      case 'score':
        break;
    }
  }

  // moves
  let moves: number;
  if (movesNeed === 0) {
    moves = clamp(Math.round(30 - diff * 12 + rng.range(-2, 2)), 15, 32);
  } else {
    const slack = 1.45 - 0.45 * diff - (label === 'superhard' ? 0.08 : 0);
    moves = clamp(Math.round(movesNeed * slack), 12, 50);
  }
  if (levelId <= 5) moves += 5;

  // star thresholds: points-per-move expectation shrinks with more colours
  const ppm = (colorCount === 4 ? 1500 : colorCount === 5 ? 650 : 450) * (0.8 + 0.7 * diff);
  let s1: number;
  if (objectives.length === 0) {
    s1 = round(moves * ppm, 500);
    objectives.push({ kind: 'score', target: s1 });
  } else {
    s1 = round(moves * ppm * 0.6, 500);
  }
  const starThresholds: [number, number, number] = [s1, round(s1 * 1.8, 500), round(s1 * 2.8, 500)];

  return {
    id: levelId,
    seed,
    rows,
    cols,
    moves,
    colorCount,
    objectives,
    starThresholds,
    layout,
    ingredientCount,
    difficulty: label,
    episode,
  };
}
