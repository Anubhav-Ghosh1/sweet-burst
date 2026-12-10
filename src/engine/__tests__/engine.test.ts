import type { Board, CandyColor, Cell, GameState, LevelConfig, Tile } from '../../types/contracts';
import { TOTAL_LEVELS } from '../../types/contracts';
import {
  addMoves,
  applyHammer,
  applyShuffle,
  createGame,
  findHint,
  findMatchGroups,
  generateLevel,
  getEpisodeName,
  getEpisodeTheme,
  hasValidMove,
  isAdjacent,
  levelColors,
  trySwap,
} from '../index';
import { applyGravity } from '../gravity';
import { Rng } from '../rng';

// ------------------------------------------------------------ helpers

let ids = 1000;
type Spec = string; // one char per cell: r/o/y/g/b/p colours, '.' = void, '#' = stone, 'C' = chocolate, 'I' = ingredient
const COLOR: Record<string, Tile['color']> = { r: 'red', o: 'orange', y: 'yellow', g: 'green', b: 'blue', p: 'purple' };

function boardFrom(rows: Spec[]): Board {
  return rows.map((row) =>
    row.split('').map((ch): Cell => {
      if (ch === '.') return { void: true, blocker: 'none', tile: null };
      if (ch === '#') return { void: false, blocker: 'stone', tile: null };
      if (ch === 'C') return { void: false, blocker: 'chocolate', tile: null };
      if (ch === 'I') return { void: false, blocker: 'none', tile: { id: ids++, color: null, special: 'none', ingredient: true } };
      return { void: false, blocker: 'none', tile: { id: ids++, color: COLOR[ch], special: 'none' } };
    }),
  );
}

function levelFor(board: Board, extra: Partial<LevelConfig> = {}): LevelConfig {
  return {
    id: 1,
    seed: 0, // palette starts at red: red, orange, yellow, green
    rows: board.length,
    cols: board[0].length,
    moves: 20,
    colorCount: 4,
    objectives: [{ kind: 'score', target: 1000 }],
    starThresholds: [1000, 2000, 3000],
    layout: board.map((row) => row.map((c) => ({ void: c.void, blocker: c.blocker }))),
    ingredientCount: 0,
    difficulty: 'easy',
    episode: 1,
    ...extra,
  };
}

function stateFrom(board: Board, extra: Partial<LevelConfig> = {}, over: Partial<GameState> = {}): GameState {
  const level = levelFor(board, extra);
  return {
    level,
    board,
    score: 0,
    movesLeft: level.moves,
    progress: level.objectives.map((o) => ({ objective: o, current: 0, done: false })),
    status: 'playing',
    stars: 0,
    rngState: 12345,
    nextTileId: 5000,
    ...over,
  };
}

function setSpecial(b: Board, r: number, c: number, s: Tile['special']) {
  const t = b[r][c].tile!;
  t.special = s;
  if (s === 'rainbow') t.color = null;
}

/** Board with no matches & a checkerboard-ish pattern using 4 colours. */
const NOMATCH = ['rogyrogy', 'gyrogyro', 'rogyrogy', 'gyrogyro', 'rogyrogy', 'gyrogyro', 'rogyrogy', 'gyrogyro'];

function hasNoMatches(board: Board) {
  return findMatchGroups(board).length === 0;
}

// ------------------------------------------------------------ generator

describe('level generator', () => {
  it('is deterministic', () => {
    for (const id of [1, 7, 33, 120, 999, 4999, 5000]) {
      expect(generateLevel(id)).toEqual(generateLevel(id));
    }
  });

  it('introduces mechanics on schedule', () => {
    expect(generateLevel(1).objectives[0].kind).toBe('score');
    expect(generateLevel(1).colorCount).toBe(4);
    expect(generateLevel(6).objectives[0].kind).toBe('jelly');
    expect(generateLevel(11).objectives[0].kind).toBe('collect');
    expect(generateLevel(21).objectives[0].kind).toBe('ice');
    expect(generateLevel(31).objectives[0].kind).toBe('ingredients');
    expect(generateLevel(51).objectives[0].kind).toBe('chocolate');
    for (let id = 1; id < 71; id++) {
      expect(generateLevel(id).layout.flat().some((c) => c.blocker === 'stone')).toBe(false);
    }
    for (let id = 1; id < 21; id++) {
      expect(generateLevel(id).layout.flat().some((c) => c.blocker === 'ice' || c.blocker === 'ice2')).toBe(false);
    }
  });

  it('episode names and themes', () => {
    expect(getEpisodeName(1)).toBe('Marshmallow Meadow');
    expect(getEpisodeName(2)).toBe('Toffee Tower');
    expect(typeof getEpisodeName(334)).toBe('string');
    const t = getEpisodeTheme(5);
    expect(t.bg).toHaveLength(2);
    expect(t.accent).toMatch(/^#/);
  });

  it('generates all levels quickly with playable start boards', () => {
    const start = Date.now();
    const kinds = new Set<string>();
    const diffs = new Set<string>();
    for (let id = 1; id <= TOTAL_LEVELS; id++) {
      const lv = generateLevel(id);
      expect(lv.id).toBe(id);
      expect(lv.rows).toBeGreaterThanOrEqual(7);
      expect(lv.rows).toBeLessThanOrEqual(9);
      expect(lv.cols).toBeGreaterThanOrEqual(7);
      expect(lv.cols).toBeLessThanOrEqual(9);
      expect(lv.layout).toHaveLength(lv.rows);
      expect(lv.episode).toBe(Math.floor((id - 1) / 15) + 1);
      expect(lv.objectives.length).toBeGreaterThan(0);
      expect(lv.starThresholds[0]).toBeLessThan(lv.starThresholds[1]);
      expect(lv.starThresholds[1]).toBeLessThan(lv.starThresholds[2]);
      let jelly = 0;
      let ice = 0;
      let choc = 0;
      for (const row of lv.layout)
        for (const c of row) {
          if (c.void) expect(c.blocker).toBe('none');
          if (c.blocker === 'jelly' || c.blocker === 'jelly2') jelly++;
          if (c.blocker === 'ice' || c.blocker === 'ice2') ice++;
          if (c.blocker === 'chocolate') choc++;
        }
      for (const o of lv.objectives) {
        kinds.add(o.kind);
        expect(o.target).toBeGreaterThan(0);
        if (o.kind === 'jelly') expect(o.target).toBe(jelly);
        if (o.kind === 'ice') expect(o.target).toBe(ice);
        if (o.kind === 'chocolate') expect(o.target).toBe(choc);
        if (o.kind === 'ingredients') expect(o.target).toBe(lv.ingredientCount);
        if (o.kind === 'collect') {
          expect(levelColors(lv)).toContain(o.color);
          expect(o.target).toBeLessThanOrEqual(lv.moves * 3);
        }
      }
      diffs.add(lv.difficulty);
      const g = createGame(lv);
      expect(hasNoMatches(g.board)).toBe(true);
      expect(hasValidMove(g.board)).toBe(true);
    }
    const elapsed = Date.now() - start;
    expect(kinds).toEqual(new Set(['score', 'jelly', 'collect', 'ice', 'ingredients', 'chocolate']));
    expect(diffs.has('superhard')).toBe(true);
    expect(elapsed).toBeLessThan(6000); // generation + board creation; generation alone is measured below
  });

  it('generateLevel alone for 5000 levels < 3s', () => {
    const start = Date.now();
    for (let id = 1; id <= TOTAL_LEVELS; id++) generateLevel(id);
    expect(Date.now() - start).toBeLessThan(3000);
  });

  it('sawtooth: episode end is harder than episode start on average', () => {
    let startSum = 0;
    let endSum = 0;
    const score = { easy: 0, medium: 1, hard: 2, superhard: 3 };
    for (let ep = 2; ep < 100; ep++) {
      startSum += score[generateLevel((ep - 1) * 15 + 1).difficulty];
      endSum += score[generateLevel((ep - 1) * 15 + 15).difficulty];
    }
    expect(endSum).toBeGreaterThan(startSum);
  });
});

// ------------------------------------------------------------ basics

describe('basics', () => {
  it('isAdjacent', () => {
    expect(isAdjacent({ r: 0, c: 0 }, { r: 0, c: 1 })).toBe(true);
    expect(isAdjacent({ r: 0, c: 0 }, { r: 1, c: 1 })).toBe(false);
    expect(isAdjacent({ r: 2, c: 2 }, { r: 2, c: 2 })).toBe(false);
  });

  it('createGame is deterministic and applies start boosters', () => {
    const lv = generateLevel(42);
    expect(createGame(lv)).toEqual(createGame(lv));
    const g = createGame(lv, { startBoosters: ['startBomb', 'startLine', 'startRainbow'] });
    const specials = g.board.flat().map((c) => c.tile?.special ?? 'none');
    expect(specials.filter((s) => s === 'bomb')).toHaveLength(1);
    expect(specials.filter((s) => s === 'lineH' || s === 'lineV')).toHaveLength(2);
    expect(specials.filter((s) => s === 'rainbow')).toHaveLength(1);
    expect(hasNoMatches(g.board)).toBe(true);
  });

  it('rejects non-matching swap without consuming a move', () => {
    const s = stateFrom(boardFrom(NOMATCH));
    const res = trySwap(s, { r: 0, c: 0 }, { r: 0, c: 1 });
    expect(res.valid).toBe(false);
    expect(res.state).toBe(s);
  });

  it('free swap works without a match and does not consume a move', () => {
    const s = stateFrom(boardFrom(NOMATCH));
    const res = trySwap(s, { r: 0, c: 0 }, { r: 0, c: 1 }, { free: true });
    expect(res.valid).toBe(true);
    expect(res.state.movesLeft).toBe(s.movesLeft);
    expect(res.steps).toHaveLength(0);
    if (!res.reshuffled) {
      expect(res.state.board[0][0].tile!.color).toBe('orange');
      expect(res.state.board[0][1].tile!.color).toBe('red');
    }
  });

  it('findHint returns a valid adjacent pair', () => {
    const g = createGame(generateLevel(10));
    const h = findHint(g)!;
    expect(h).not.toBeNull();
    expect(isAdjacent(h[0], h[1])).toBe(true);
    expect(trySwap(g, h[0], h[1]).valid).toBe(true);
  });

  it('does not mutate the input state and steps are independent snapshots', () => {
    const g = createGame(generateLevel(12));
    const before = JSON.stringify(g);
    const h = findHint(g)!;
    const res = trySwap(g, h[0], h[1]);
    expect(JSON.stringify(g)).toBe(before);
    expect(res.steps.length).toBeGreaterThan(0);
    for (let i = 1; i < res.steps.length; i++) expect(res.steps[i].boardAfter).not.toBe(res.steps[i - 1].boardAfter);
    expect(res.steps[res.steps.length - 1].boardAfter).not.toBe(res.state.board);
  });
});

// ------------------------------------------------------------ matching & specials

describe('matching & specials', () => {
  // row 0: r r o r  -> swapping (0,2)<->(1,2) brings 'r' down? we instead craft explicit boards.
  it('3-match clears, scores and refills', () => {
    const b = boardFrom(['rrgy', 'gyrg', 'yrgy', 'gyyr']);
    const s = stateFrom(b);
    // move (1,2) red up into (0,2): r r r y
    const res = trySwap(s, { r: 1, c: 2 }, { r: 0, c: 2 });
    expect(res.valid).toBe(true);
    expect(res.steps[0].cleared).toHaveLength(3);
    expect(res.steps[0].scoreGained).toBeGreaterThanOrEqual(180);
    expect(res.state.movesLeft).toBe(19);
    expect(res.state.board.flat().every((c) => c.tile !== null)).toBe(true);
    expect(hasNoMatches(res.state.board)).toBe(true);
  });

  it('horizontal 4-match creates lineV at swap position', () => {
    const b = boardFrom(['rrgrr', 'gyryg', 'yogoy', 'gyoyg', 'oygyo']);
    const s = stateFrom(b);
    // swap (1,2) red up into (0,2): r r r r r? no: row0 = r r g r r -> becomes r r r r r (5) — use 4 variant below
    const b4 = boardFrom(['rrgro', 'gyryg', 'yogoy', 'gyoyg', 'oygyo']);
    const res = trySwap(stateFrom(b4), { r: 1, c: 2 }, { r: 0, c: 2 });
    expect(res.valid).toBe(true);
    expect(res.steps[0].created).toHaveLength(1);
    expect(res.steps[0].created[0].tile.special).toBe('lineV');
    expect(res.steps[0].created[0].pos).toEqual({ r: 0, c: 2 });
    // 5 in a row -> rainbow
    const res5 = trySwap(s, { r: 1, c: 2 }, { r: 0, c: 2 });
    expect(res5.steps[0].created[0].tile.special).toBe('rainbow');
    expect(res5.steps[0].created[0].tile.color).toBeNull();
  });

  it('vertical 4-match creates lineH', () => {
    const b = boardFrom(['ryo', 'ryg', 'goy', 'ryo']);
    // swap (2,1)? we need column 0: r r g r -> move red from (2,1)? (2,1) is 'o'. Use (2,0)<->(2,1) with red at (2,1)
    b[2][1].tile!.color = 'red';
    const res = trySwap(stateFrom(b), { r: 2, c: 1 }, { r: 2, c: 0 });
    expect(res.valid).toBe(true);
    expect(res.steps[0].created[0].tile.special).toBe('lineH');
  });

  it('L/T shape creates bomb', () => {
    const b = boardFrom(['rgyo', 'rgyb', 'grro', 'ogyg']);
    // swap (2,0) g with (3,0)? make L: column0 r r _ and row2 _ r r ; move red into (2,0) from... put red at (3,0)
    b[3][0].tile!.color = 'red';
    const res = trySwap(stateFrom(b), { r: 3, c: 0 }, { r: 2, c: 0 });
    expect(res.valid).toBe(true);
    expect(res.steps[0].created[0].tile.special).toBe('bomb');
    expect(res.steps[0].created[0].pos).toEqual({ r: 2, c: 0 });
  });

  it('line special activation clears whole row', () => {
    const b = boardFrom(['rrgyogy', 'gyrogyo', 'yogyrog', 'ogyogyr']);
    setSpecial(b, 0, 0, 'lineH');
    const res = trySwap(stateFrom(b), { r: 1, c: 2 }, { r: 0, c: 2 });
    expect(res.valid).toBe(true);
    const rowCleared = res.steps[0].cleared.filter((p) => p.r === 0);
    expect(rowCleared).toHaveLength(7);
  });

  it('bomb activation clears 3x3', () => {
    const b = boardFrom(['ogyogy', 'yrogyo', 'grgyog', 'orogyo', 'gyogyr']);
    // column 1: r(1,1) g(2,1) r(3,1); swap (2,0) g? put red at (2,0) and swap to (2,1)
    b[2][0].tile!.color = 'red';
    setSpecial(b, 3, 1, 'bomb');
    const res = trySwap(stateFrom(b), { r: 2, c: 0 }, { r: 2, c: 1 });
    expect(res.valid).toBe(true);
    const keys = new Set(res.steps[0].cleared.map((p) => `${p.r},${p.c}`));
    for (let r = 2; r <= 4; r++) for (let c = 0; c <= 2; c++) expect(keys.has(`${r},${c}`)).toBe(true);
  });

  it('rainbow + colour clears all of that colour', () => {
    const b = boardFrom(NOMATCH);
    setSpecial(b, 0, 0, 'rainbow');
    const res = trySwap(stateFrom(b), { r: 0, c: 0 }, { r: 0, c: 1 }); // with orange
    expect(res.valid).toBe(true);
    const oranges = NOMATCH.join('').split('').filter((x) => x === 'o').length;
    expect(res.steps[0].cleared.length).toBe(oranges + 1);
  });

  it('line + line combo clears row and column', () => {
    const b = boardFrom(NOMATCH);
    setSpecial(b, 3, 3, 'lineH');
    setSpecial(b, 3, 4, 'lineV');
    const res = trySwap(stateFrom(b), { r: 3, c: 3 }, { r: 3, c: 4 });
    expect(res.valid).toBe(true);
    const keys = new Set(res.steps[0].cleared.map((p) => `${p.r},${p.c}`));
    for (let i = 0; i < 8; i++) {
      expect(keys.has(`3,${i}`)).toBe(true);
      expect(keys.has(`${i},4`)).toBe(true);
    }
  });

  it('line + bomb combo clears 3 rows and 3 columns', () => {
    const b = boardFrom(NOMATCH);
    setSpecial(b, 3, 3, 'lineH');
    setSpecial(b, 3, 4, 'bomb');
    const res = trySwap(stateFrom(b), { r: 3, c: 3 }, { r: 3, c: 4 });
    const keys = new Set(res.steps[0].cleared.map((p) => `${p.r},${p.c}`));
    for (let i = 0; i < 8; i++)
      for (const d of [-1, 0, 1]) {
        expect(keys.has(`${3 + d},${i}`)).toBe(true);
        expect(keys.has(`${i},${4 + d}`)).toBe(true);
      }
  });

  it('bomb + bomb combo clears 5x5', () => {
    const b = boardFrom(NOMATCH);
    setSpecial(b, 3, 3, 'bomb');
    setSpecial(b, 3, 4, 'bomb');
    const res = trySwap(stateFrom(b), { r: 3, c: 3 }, { r: 3, c: 4 });
    const keys = new Set(res.steps[0].cleared.map((p) => `${p.r},${p.c}`));
    for (let r = 1; r <= 5; r++) for (let c = 2; c <= 6; c++) expect(keys.has(`${r},${c}`)).toBe(true);
  });

  it('rainbow + line converts colour to lines and fires', () => {
    const b = boardFrom(NOMATCH);
    setSpecial(b, 0, 0, 'rainbow');
    setSpecial(b, 0, 1, 'lineH'); // orange line
    const res = trySwap(stateFrom(b), { r: 0, c: 0 }, { r: 0, c: 1 });
    expect(res.valid).toBe(true);
    // all orange tiles fire lines: rows/cols of every orange => more than just the oranges get cleared
    const oranges = NOMATCH.join('').split('').filter((x) => x === 'o').length;
    expect(res.steps[0].cleared.length).toBeGreaterThan(oranges * 2);
  });

  it('rainbow + bomb converts colour to bombs', () => {
    const b = boardFrom(NOMATCH);
    setSpecial(b, 0, 0, 'rainbow');
    setSpecial(b, 0, 1, 'bomb');
    const res = trySwap(stateFrom(b), { r: 0, c: 0 }, { r: 0, c: 1 });
    expect(res.steps[0].cleared.length).toBeGreaterThan(30);
  });

  it('rainbow + rainbow clears the whole board', () => {
    const b = boardFrom(NOMATCH);
    setSpecial(b, 0, 0, 'rainbow');
    setSpecial(b, 0, 1, 'rainbow');
    const res = trySwap(stateFrom(b), { r: 0, c: 0 }, { r: 0, c: 1 });
    expect(res.steps[0].cleared.length).toBe(64);
  });
});

// ------------------------------------------------------------ gravity

describe('gravity', () => {
  it('drops tiles down past voids and refills from top', () => {
    const b = boardFrom(['rg', '.o', 'yb']);
    const top = b[0][0].tile!;
    b[2][0].tile = null;
    const ctx = {
      rng: new Rng(1),
      nextTileId: 9000,
      colors: ['red', 'green'] as CandyColor[],
      ingredientsToSpawn: 0,
      ingredientsOnBoard: 0,
      maxIngredientsOnBoard: 0,
    };
    const falls = applyGravity(b, ctx);
    expect(b[2][0].tile).toBe(top);
    expect(b[1][0].tile).toBeNull(); // void
    expect(b[0][0].tile).not.toBeNull();
    expect(b[0][0].tile!.id).toBe(9000);
    expect(falls).toEqual(
      expect.arrayContaining([
        { id: top.id, from: { r: 0, c: 0 }, to: { r: 2, c: 0 } },
        { id: 9000, from: { r: -1, c: 0 }, to: { r: 0, c: 0 } },
      ]),
    );
  });

  it('ice-locked tiles do not fall', () => {
    const b = boardFrom(['r', 'g', 'y']);
    b[1][0].blocker = 'ice';
    const iced = b[1][0].tile;
    b[2][0].tile = null;
    const ctx = { rng: new Rng(1), nextTileId: 1, colors: ['red'] as CandyColor[], ingredientsToSpawn: 0, ingredientsOnBoard: 0, maxIngredientsOnBoard: 0 };
    applyGravity(b, ctx);
    expect(b[1][0].tile).toBe(iced);
    expect(b[2][0].tile!.color).toBe('red');
  });
});

// ------------------------------------------------------------ blockers & objectives

describe('blockers & objectives', () => {
  it('jelly is cleared under matched tiles and progresses objective', () => {
    const b = boardFrom(['rrgy', 'gyrg', 'yrgy', 'gyyr']);
    b[0][0].blocker = 'jelly';
    b[0][1].blocker = 'jelly2';
    const s = stateFrom(b, { objectives: [{ kind: 'jelly', target: 2 }] });
    const res = trySwap(s, { r: 1, c: 2 }, { r: 0, c: 2 });
    expect(res.state.progress[0].current).toBe(1);
    expect(res.state.board[0][1].blocker).toBe('jelly');
    expect(res.state.board[0][0].blocker).toBe('none');
  });

  it('ice: frozen tile cannot be swapped; matching cracks ice and keeps tile', () => {
    const b = boardFrom(['rrgy', 'gyrg', 'yrgy', 'gyyr']);
    b[0][0].blocker = 'ice';
    const s = stateFrom(b, { objectives: [{ kind: 'ice', target: 1 }, { kind: 'score', target: 100000 }] });
    expect(trySwap(s, { r: 0, c: 0 }, { r: 1, c: 0 }).valid).toBe(false);
    const res = trySwap(s, { r: 1, c: 2 }, { r: 0, c: 2 });
    expect(res.valid).toBe(true);
    expect(res.state.board[0][0].blocker).toBe('none');
    expect(res.state.progress[0].current).toBe(1);
  });

  it('stone is removed by an adjacent match', () => {
    const b = boardFrom(['rrgy', '#yrg', 'yrgy', 'gyyr']);
    const res = trySwap(stateFrom(b), { r: 1, c: 2 }, { r: 0, c: 2 });
    expect(res.steps[0].boardAfter[1][0].blocker).toBe('none');
  });

  it('chocolate spreads when none destroyed, and is destroyed by adjacent match', () => {
    const b = boardFrom(['rrgyo', 'gyrgy', 'yogyo', 'ogyoC']);
    const s = stateFrom(b, { objectives: [{ kind: 'chocolate', target: 2 }] });
    const res = trySwap(s, { r: 1, c: 2 }, { r: 0, c: 2 });
    const choc = res.state.board.flat().filter((c) => c.blocker === 'chocolate').length;
    expect(choc).toBe(2);

    const b2 = boardFrom(['rrgyo', 'Cyrgy', 'yogyo', 'ogyog']);
    const s2 = stateFrom(b2, { objectives: [{ kind: 'chocolate', target: 2 }] });
    const res2 = trySwap(s2, { r: 1, c: 2 }, { r: 0, c: 2 });
    expect(res2.state.board.flat().filter((c) => c.blocker === 'chocolate').length).toBe(0);
    expect(res2.state.progress[0].current).toBe(1);
  });

  it('ingredients drop and are collected at the bottom', () => {
    // ingredient at (2,0) above bottom; clearing row 3 tiles below it brings it down
    const b = boardFrom(['ogyo', 'gyog', 'yogy', 'Iyrg', 'rrgy']);
    const s = stateFrom(b, { objectives: [{ kind: 'ingredients', target: 1 }], ingredientCount: 1 });
    const res = trySwap(s, { r: 3, c: 2 }, { r: 4, c: 2 });
    expect(res.valid).toBe(true);
    expect(res.state.progress[0].current).toBe(1);
    expect(res.state.status).toBe('won');
    expect(res.state.board.flat().some((c) => c.tile?.ingredient)).toBe(false);
  });

  it('collect objective counts colour', () => {
    const b = boardFrom(['rrgy', 'gyrg', 'yrgy', 'gyyr']);
    const s = stateFrom(b, { objectives: [{ kind: 'collect', color: 'red', target: 50 }] });
    const res = trySwap(s, { r: 1, c: 2 }, { r: 0, c: 2 });
    expect(res.state.progress[0].current).toBeGreaterThanOrEqual(3);
  });
});

// ------------------------------------------------------------ win / lose / boosters

describe('win / lose / boosters', () => {
  it('wins when objectives are done and sugar rush converts remaining moves', () => {
    const b = boardFrom(['rrgyog', 'gyrgyo', 'yogyog', 'ogyogy', 'gyogyo', 'yogyog']);
    const s = stateFrom(b, { objectives: [{ kind: 'score', target: 100 }], starThresholds: [100, 1e6, 2e6] }, { movesLeft: 6 });
    const res = trySwap(s, { r: 1, c: 2 }, { r: 0, c: 2 });
    expect(res.state.status).toBe('won');
    expect(res.state.movesLeft).toBe(0);
    expect(res.state.stars).toBeGreaterThanOrEqual(1);
    const created = res.steps.flatMap((st) => st.created).filter((c) => c.tile.special === 'lineH' || c.tile.special === 'lineV');
    expect(created.length).toBeGreaterThanOrEqual(5);
    expect(res.state.board.flat().some((c) => c.tile && c.tile.special !== 'none')).toBe(false);
    // no further moves accepted
    expect(trySwap(res.state, { r: 0, c: 0 }, { r: 0, c: 1 }).valid).toBe(false);
  });

  it('loses when moves run out; addMoves resumes play', () => {
    const b = boardFrom(['rrgy', 'gyrg', 'yrgy', 'gyyr']);
    const s = stateFrom(b, { objectives: [{ kind: 'score', target: 1e9 }], starThresholds: [1e9, 2e9, 3e9] }, { movesLeft: 1 });
    const res = trySwap(s, { r: 1, c: 2 }, { r: 0, c: 2 });
    expect(res.state.status).toBe('lost');
    expect(res.state.stars).toBe(0);
    const resumed = addMoves(res.state, 5);
    expect(resumed.status).toBe('playing');
    expect(resumed.movesLeft).toBe(5);
  });

  it('hammer destroys a tile without consuming a move; ingredient is immune', () => {
    const g = createGame(generateLevel(3));
    const res = applyHammer(g, { r: 3, c: 3 });
    expect(res.valid).toBe(true);
    expect(res.state.movesLeft).toBe(g.movesLeft);
    expect(res.steps[0].cleared).toContainEqual({ r: 3, c: 3 });
    const b = boardFrom(['Iog', 'gyo', 'ogy']);
    expect(applyHammer(stateFrom(b), { r: 0, c: 0 }).valid).toBe(false);
  });

  it('shuffle keeps tiles, no matches, has a move', () => {
    const g = createGame(generateLevel(77));
    const s = applyShuffle(g);
    const colorsBefore = g.board.flat().map((c) => c.tile?.color ?? '-').sort();
    const colorsAfter = s.board.flat().map((c) => c.tile?.color ?? '-').sort();
    expect(colorsAfter).toEqual(colorsBefore);
    expect(hasNoMatches(s.board)).toBe(true);
    expect(hasValidMove(s.board)).toBe(true);
    expect(s.rngState).not.toBe(g.rngState);
  });

  it('reshuffles when no valid move remains after a swap', () => {
    // find a stuck board with two adjacent equal tiles: a free swap of those changes nothing
    const rng = new Rng(7);
    let s: GameState | null = null;
    let pair: [{ r: number; c: number }, { r: number; c: number }] | null = null;
    for (let i = 0; i < 200000 && !s; i++) {
      const spec = Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => 'royg'[rng.int(4)]).join(''));
      const b = boardFrom(spec);
      if (!hasNoMatches(b) || hasValidMove(b)) continue;
      for (let r = 0; r < 4 && !pair; r++)
        for (let c = 0; c < 3 && !pair; c++) if (spec[r][c] === spec[r][c + 1]) pair = [{ r, c }, { r, c: c + 1 }];
      if (pair) s = stateFrom(b);
    }
    expect(s).not.toBeNull();
    expect(hasValidMove(s!.board)).toBe(false);
    const res = trySwap(s!, pair![0], pair![1], { free: true });
    expect(res.reshuffled).toBe(true);
    expect(hasValidMove(res.state.board)).toBe(true);
    expect(hasNoMatches(res.state.board)).toBe(true);
  });
});

// ------------------------------------------------------------ simulation / perf

describe('simulation', () => {
  it('random hint-play never breaks invariants and swaps are fast', () => {
    let totalMs = 0;
    let swaps = 0;
    for (const id of [1, 8, 15, 25, 35, 55, 75, 150, 600, 2500, 4999]) {
      let g = createGame(generateLevel(id), { startBoosters: ['startBomb', 'startLine'] });
      let guard = 0;
      while (g.status === 'playing' && guard++ < 80) {
        const h = findHint(g);
        expect(h).not.toBeNull();
        const t0 = performance.now();
        const res = trySwap(g, h![0], h![1]);
        totalMs += performance.now() - t0;
        swaps++;
        expect(res.valid).toBe(true);
        g = res.state;
        if (g.status === 'playing') {
          expect(hasNoMatches(g.board)).toBe(true);
          expect(hasValidMove(g.board)).toBe(true);
        }
        for (const row of g.board)
          for (const cell of row) {
            if (cell.void || cell.blocker === 'stone' || cell.blocker === 'chocolate') expect(cell.tile).toBeNull();
            else expect(cell.tile).not.toBeNull();
          }
      }
      expect(g.status).not.toBe('playing');
    }
    expect(totalMs / swaps).toBeLessThan(5);
  });
});
