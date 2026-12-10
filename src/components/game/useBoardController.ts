import { useCallback, useEffect, useRef, useState } from 'react';
import { useSharedValue } from 'react-native-reanimated';

import { addMoves, applyHammer, applyShuffle, findHint, findMatchGroups, isAdjacent, trySwap } from '@/engine';
import { useGameStore } from '@/store/useGameStore';
import type { Board, BoosterId, GameState, Pos, SwapResult, Tile } from '@/types/contracts';

import type { EnterInfo } from './Board';
import { type EffectItem, shake } from './Effects';
import { haptic, sfx } from './feedback';
import { CANDY_PALETTE, fallDuration, T } from './theme';

const wait = (ms: number) => new Promise<void>((res) => setTimeout(res, ms));

/** Above this many pops in one step, bursts drop their particles to keep frames smooth. */
const LITE_BURST_THRESHOLD = 14;
/** Must match the engine's combo multiplier cap. */
const MAX_MULTIPLIER = 5;

function swapTiles(board: Board, a: Pos, b: Pos): Board {
  const next = board.map((row) => row.slice());
  const ta = next[a.r][a.c];
  const tb = next[b.r][b.c];
  next[a.r][a.c] = { ...ta, tile: tb.tile };
  next[b.r][b.c] = { ...tb, tile: ta.tile };
  return next;
}

/** Consume one booster from the store. */
function consumeBooster(id: BoosterId): boolean {
  const store = useGameStore.getState();
  const take = store['useBooster'];
  return take(id);
}

export type ArmedBooster = 'hammer' | 'swapAny' | null;

let fxSeq = 0;

/**
 * Owns the visual board + engine state for one game, and plays engine CascadeSteps
 * as a sequence of animations. Input is ignored while a sequence is playing.
 */
export function useBoardController(initial: GameState, size: number) {
  const gameRef = useRef<GameState>(initial);
  const displayRef = useRef<Board>(initial.board);
  const busyRef = useRef(false);
  const lockedRef = useRef(false);
  const mounted = useRef(true);
  const sizeRef = useRef(size);
  sizeRef.current = size;

  const [game, setGame] = useState<GameState>(initial);
  const [board, setBoardState] = useState<Board>(initial.board);
  const [enter, setEnter] = useState<Map<number, EnterInfo>>(() => new Map());
  const [movesLeft, setMovesLeft] = useState(initial.movesLeft);
  const [displayScore, setDisplayScore] = useState(initial.score);
  const [selected, setSelectedState] = useState<Pos | null>(null);
  const selRef = useRef<Pos | null>(null);
  const setSelected = useCallback((p: Pos | null) => {
    selRef.current = p;
    setSelectedState(p);
  }, []);
  const [hint, setHint] = useState<[Pos, Pos] | null>(null);
  const [effects, setEffects] = useState<EffectItem[]>([]);
  const [combo, setCombo] = useState<{ key: number; level: number } | null>(null);
  const [comboCount, setComboCount] = useState(0);
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusyState] = useState(false);
  const [locked, setLockedState] = useState(false);
  const [armed, setArmedState] = useState<ArmedBooster>(null);
  const armedRef = useRef<ArmedBooster>(null);
  const [idleTick, setIdleTick] = useState(0);
  const shakeX = useSharedValue(0);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const showBoard = useCallback((b: Board, en?: Map<number, EnterInfo>) => {
    displayRef.current = b;
    setEnter(en ?? new Map());
    setBoardState(b);
  }, []);

  const setBusy = (v: boolean) => {
    busyRef.current = v;
    setBusyState(v);
  };

  const setArmed = useCallback((a: ArmedBooster) => {
    armedRef.current = a;
    setArmedState(a);
    setSelected(null);
  }, []);

  const setLocked = useCallback((v: boolean) => {
    lockedRef.current = v;
    setLockedState(v);
  }, []);

  const poke = useCallback(() => {
    setHint(null);
    setIdleTick((t) => t + 1);
  }, []);

  const canInput = () => !busyRef.current && !lockedRef.current && gameRef.current.status === 'playing';

  const pushEffects = useCallback((items: EffectItem[]) => {
    if (!items.length) return;
    const keys = new Set(items.map((i) => i.key));
    setEffects((e) => e.concat(items));
    setTimeout(() => {
      if (mounted.current) setEffects((e) => e.filter((i) => !keys.has(i.key)));
    }, 1000);
  }, []);

  const finish = useCallback(
    (state: GameState) => {
      gameRef.current = state;
      setGame(state);
      setMovesLeft(state.movesLeft);
      setDisplayScore(state.score);
      setComboCount(0);
      setBusy(false);
      poke();
    },
    [poke],
  );

  /** Plays every cascade step of a SwapResult. */
  const play = useCallback(
    async (res: SwapResult, swapPair?: [Pos, Pos]) => {
      setBusy(true);
      setSelected(null);
      setHint(null);
      setMovesLeft(res.state.movesLeft);
      let cur = displayRef.current;
      let score = gameRef.current.score;

      if (swapPair) {
        cur = swapTiles(cur, swapPair[0], swapPair[1]);
        showBoard(cur);
        sfx('swap');
        await wait(T.swap + 20);
      }

      for (const step of res.steps) {
        if (!mounted.current) return;
        const after = step.boardAfter;
        const rows = after.length;
        const afterById = new Map<number, Tile>();
        for (const row of after) for (const cell of row) if (cell.tile) afterById.set(cell.tile.id, cell.tile);

        // ---- Phase 0: link matched gems of the same colour ------------------
        let groups: ReturnType<typeof findMatchGroups> = [];
        try {
          groups = findMatchGroups(cur);
        } catch {
          groups = [];
        }
        if (groups.length) {
          const links: EffectItem[] = [];
          for (const g of groups)
            for (const run of g.runs) {
              const first = run.cells[0];
              links.push({ kind: 'link', key: `k${++fxSeq}`, r: first.r, c: first.c, len: run.cells.length, dir: run.dir, color: g.color });
            }
          pushEffects(links);
          await wait(T.link);
          if (!mounted.current) return;
        }

        // ---- Phase A: clear --------------------------------------------------
        const fx: EffectItem[] = [];
        let specialHit = false;
        let bigHit = false;
        const hybridIds = new Set<number>();
        const hybrid: Board = cur.map((row, r) =>
          row.map((cell, c) => {
            const t = cell.tile;
            const ac = after[r]?.[c] ?? cell;
            let tile: Tile | null = null;
            if (t) {
              const survivor = afterById.get(t.id);
              if (survivor) {
                tile = survivor;
                hybridIds.add(t.id);
              } else {
                const k = `${++fxSeq}`;
                fx.push({ kind: 'burst', key: `b${k}`, r, c, color: t.color, special: t.special, ingredient: !!t.ingredient });
                if (t.special === 'lineH' || t.special === 'lineV') {
                  specialHit = true;
                  fx.push({ kind: 'beam', key: `l${k}`, r, c, dir: t.special === 'lineH' ? 'h' : 'v' });
                } else if (t.special === 'bomb') {
                  specialHit = bigHit = true;
                  fx.push({ kind: 'shock', key: `s${k}`, r, c, radius: 1.5 });
                } else if (t.special === 'rainbow') {
                  specialHit = bigHit = true;
                  fx.push({ kind: 'shock', key: `s${k}`, r, c, radius: 3.5 });
                }
              }
            }
            return { void: cell.void, blocker: ac.blocker, tile };
          }),
        );

        if (step.cleared.length && step.scoreGained > 0) {
          const s = sizeRef.current;
          const cx = step.cleared.reduce((a, p) => a + p.c, 0) / step.cleared.length;
          const cy = step.cleared.reduce((a, p) => a + p.r, 0) / step.cleared.length;
          const firstColor = cur[step.cleared[0].r]?.[step.cleared[0].c]?.tile?.color;
          fx.push({
            kind: 'score',
            key: `p${++fxSeq}`,
            x: (cx + 0.5) * s,
            y: (cy + 0.5) * s,
            value: step.scoreGained,
            color: firstColor ? CANDY_PALETTE[firstColor].light : '#FFE14D',
            mult: Math.min(step.combo, MAX_MULTIPLIER),
          });
        }
        let bursts = 0;
        for (const e of fx) if (e.kind === 'burst') bursts++;
        if (bursts > LITE_BURST_THRESHOLD) for (const e of fx) if (e.kind === 'burst' && e.special === 'none') e.lite = true;

        const created = new Set(step.created.map((x) => x.tile.id));
        if (step.created.some((x) => !hybridIds.has(x.tile.id))) specialHit = true;

        showBoard(hybrid);
        pushEffects(fx);
        score += step.scoreGained;
        setDisplayScore(score);
        setComboCount(step.combo);
        if (step.combo >= 2) setCombo({ key: ++fxSeq, level: step.combo });
        if (step.combo >= 3) sfx('combo');
        else if (specialHit) sfx('special');
        else sfx('match');
        haptic(bigHit ? 'heavy' : specialHit ? 'medium' : 'light');
        if (bigHit) shake(shakeX, 7);
        await wait(T.clear);
        if (!mounted.current) return;

        // ---- Phase B: gravity / refill ------------------------------------
        const en = new Map<number, EnterInfo>();
        let maxDist = 0;
        const fallIds = new Set<number>();
        for (const f of step.falls) {
          fallIds.add(f.id);
          maxDist = Math.max(maxDist, f.to.r - f.from.r);
          if (!hybridIds.has(f.id)) en.set(f.id, { r: f.from.r, c: f.from.c, pop: created.has(f.id) });
        }
        for (const cr of step.created) {
          if (!hybridIds.has(cr.tile.id) && !fallIds.has(cr.tile.id)) en.set(cr.tile.id, { r: cr.pos.r, c: cr.pos.c, pop: true });
        }
        // Fallback: new tiles the engine didn't describe drop in from above their column.
        const cols = after[0]?.length ?? 0;
        for (let c = 0; c < cols; c++) {
          const fresh: number[] = [];
          for (let r = 0; r < rows; r++) {
            const t = after[r][c].tile;
            if (t && !hybridIds.has(t.id) && !en.has(t.id)) fresh.push(r);
          }
          fresh.forEach((r) => {
            const t = after[r][c].tile!;
            en.set(t.id, { r: r - fresh.length, c, pop: false });
            maxDist = Math.max(maxDist, fresh.length);
          });
        }
        showBoard(after, en);
        cur = after;
        await wait(maxDist > 0 ? fallDuration(maxDist) + 90 : 80);
      }

      if (!mounted.current) return;
      if (res.state.board !== cur) {
        if (res.reshuffled) {
          setBanner('No moves left — shuffling!');
          await wait(700);
        }
        showBoard(res.state.board);
        await wait(T.swap + 180);
        if (res.reshuffled) setBanner(null);
      }
      finish(res.state);
    },
    [finish, pushEffects, shakeX, showBoard],
  );

  const doSwap = useCallback(
    (a: Pos, b: Pos) => {
      if (!canInput()) return;
      const free = armedRef.current === 'swapAny';
      let res: SwapResult;
      try {
        res = trySwap(gameRef.current, a, b, free ? { free: true } : undefined);
      } catch {
        return;
      }
      if (!res.valid) {
        setBusy(true);
        setSelected(null);
        const swapped = swapTiles(displayRef.current, a, b);
        const original = displayRef.current;
        showBoard(swapped);
        sfx('invalid');
        haptic('light');
        setTimeout(() => {
          if (!mounted.current) return;
          showBoard(original);
          setTimeout(() => {
            setBusy(false);
            poke();
          }, T.swap);
        }, T.swap + 40);
        return;
      }
      if (free) {
        consumeBooster('swapAny');
        setArmed(null);
      }
      void play(res, [a, b]);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [play, poke, setArmed, showBoard],
  );

  const onTap = useCallback(
    (p: Pos) => {
      if (!canInput()) return;
      poke();
      if (armedRef.current === 'hammer') {
        let res: SwapResult;
        try {
          res = applyHammer(gameRef.current, p);
        } catch {
          return;
        }
        if (!res.valid) {
          sfx('invalid');
          return;
        }
        consumeBooster('hammer');
        setArmed(null);
        haptic('heavy');
        void play(res);
        return;
      }
      const sel = selRef.current;
      if (sel && sel.r === p.r && sel.c === p.c) {
        setSelected(null);
        return;
      }
      if (sel && isAdjacent(sel, p)) {
        setSelected(null);
        doSwap(sel, p);
        return;
      }
      sfx('tap');
      haptic('light');
      setSelected(p);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [doSwap, play, poke, setArmed],
  );

  const onSwipe = useCallback(
    (a: Pos, b: Pos) => {
      poke();
      doSwap(a, b);
    },
    [doSwap, poke],
  );

  /** Shuffle booster (already paid for). */
  const shuffleNow = useCallback(async () => {
    if (busyRef.current) return;
    setBusy(true);
    setSelected(null);
    setBanner('Shuffle!');
    sfx('special');
    haptic('medium');
    const next = applyShuffle(gameRef.current);
    showBoard(next.board);
    await wait(T.swap + 300);
    if (!mounted.current) return;
    setBanner(null);
    finish(next);
  }, [finish, showBoard]);

  /** Adds moves (booster, ad reward or coin purchase) and resumes play. */
  const giveMoves = useCallback(
    (n: number) => {
      const next = addMoves(gameRef.current, n);
      const resumed: GameState = next.movesLeft > 0 && next.status === 'lost' ? { ...next, status: 'playing' } : next;
      gameRef.current = resumed;
      setGame(resumed);
      setMovesLeft(resumed.movesLeft);
      sfx('coin');
      poke();
    },
    [poke],
  );

  const reset = useCallback(
    (state: GameState) => {
      gameRef.current = state;
      busyRef.current = false;
      setBusyState(false);
      setGame(state);
      setMovesLeft(state.movesLeft);
      setDisplayScore(state.score);
      setSelected(null);
      setHint(null);
      setEffects([]);
      setCombo(null);
      setComboCount(0);
      setArmed(null);
      showBoard(state.board);
      poke();
    },
    [poke, setArmed, showBoard],
  );

  // Idle hint after 5s.
  useEffect(() => {
    if (busy || locked || game.status !== 'playing') return;
    const id = setTimeout(() => {
      if (busyRef.current || lockedRef.current) return;
      try {
        const h = findHint(gameRef.current);
        if (h) setHint(h);
      } catch {
        // ignore
      }
    }, T.hintIdle);
    return () => clearTimeout(id);
  }, [idleTick, busy, locked, game.status]);

  return {
    game,
    gameRef,
    board,
    enter,
    movesLeft,
    displayScore,
    selected,
    hint,
    effects,
    combo,
    comboCount,
    banner,
    busy,
    armed,
    shakeX,
    onTap,
    onSwipe,
    setArmed,
    setLocked,
    shuffleNow,
    giveMoves,
    reset,
  };
}
