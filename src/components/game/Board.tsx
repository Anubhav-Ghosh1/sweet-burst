import { memo, type ReactElement, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';

import type { Board as BoardT, Pos } from '@/types/contracts';

import { CellBase, CellOverlay, isOverlayBlocker } from './CellBackground';
import { Beam, Burst, ComboCallout, ComboMeter, MatchLink, ScorePopup, Shock, type EffectItem } from './Effects';
import { TileView } from './TileView';

export type EnterInfo = { r: number; c: number; pop: boolean };

export interface BoardProps {
  board: BoardT;
  size: number;
  enter: Map<number, EnterInfo>;
  selected: Pos | null;
  hint: [Pos, Pos] | null;
  effects: EffectItem[];
  combo: { key: number; level: number } | null;
  /** Live cascade counter for the combo meter (0 when idle). */
  comboCount: number;
  shakeX: SharedValue<number>;
  onTap: (p: Pos) => void;
  onSwipe: (from: Pos, to: Pos) => void;
}

const same = (a: Pos | null | undefined, r: number, c: number) => !!a && a.r === r && a.c === c;

/** Static-ish layer of cells. Only re-renders when the blocker layout changes. */
const CellLayer = memo(function CellLayer({ sig, board, size, overlay }: { sig: string; board: BoardT; size: number; overlay: boolean }) {
  void sig;
  const out: ReactElement[] = [];
  for (let r = 0; r < board.length; r++) {
    for (let c = 0; c < board[r].length; c++) {
      const cell = board[r][c];
      if (cell.void) continue;
      if (overlay) {
        if (isOverlayBlocker(cell.blocker))
          out.push(<CellOverlay key={`${r}-${c}-${cell.blocker}`} r={r} c={c} size={size} blocker={cell.blocker} />);
      } else {
        out.push(<CellBase key={`${r}-${c}`} r={r} c={c} size={size} blocker={cell.blocker} />);
      }
    }
  }
  return <>{out}</>;
}, (a, b) => a.sig === b.sig && a.size === b.size && a.overlay === b.overlay);

function blockerSig(board: BoardT): string {
  let s = '';
  for (const row of board) for (const cell of row) s += cell.void ? '_' : cell.blocker[0] + cell.blocker.slice(-1);
  return s;
}

export const GameBoard = memo(function GameBoard(props: BoardProps) {
  const { board, size, enter, selected, hint, effects, combo, comboCount, shakeX } = props;
  const rows = board.length;
  const cols = board[0]?.length ?? 0;
  const W = cols * size;
  const H = rows * size;

  // Gesture callbacks read the latest props through a ref so the gesture object stays stable.
  const cb = useRef(props);
  cb.current = props;
  const g = useRef({ start: null as Pos | null, swiped: false, moved: 0 });

  // The gesture config MUST be referentially stable: gesture-handler v3 re-sends the
  // config to native and re-registers its event handlers whenever it changes, and this
  // board re-renders several times per move (swap, clear, fall). Everything it needs
  // is read through refs, so it is built once.
  const panConfig = useMemo(() => {
    const cellAt = (x: number, y: number): Pos | null => {
      const s = cb.current.size;
      const b = cb.current.board;
      const c = Math.floor(x / s);
      const r = Math.floor(y / s);
      if (r < 0 || c < 0 || r >= b.length || c >= (b[0]?.length ?? 0)) return null;
      if (b[r][c].void) return null;
      return { r, c };
    };
    return {
      runOnJS: true,
      minDistance: 4,
      onBegin: (e: { x: number; y: number }) => {
        g.current = { start: cellAt(e.x, e.y), swiped: false, moved: 0 };
      },
      onUpdate: (e: { translationX: number; translationY: number }) => {
        const st = g.current;
        if (!st.start || st.swiped) return;
        const dx = e.translationX;
        const dy = e.translationY;
        st.moved = Math.max(Math.abs(dx), Math.abs(dy));
        const th = cb.current.size * 0.32;
        if (st.moved < th) return;
        st.swiped = true;
        const to: Pos =
          Math.abs(dx) > Math.abs(dy) ? { r: st.start.r, c: st.start.c + (dx > 0 ? 1 : -1) } : { r: st.start.r + (dy > 0 ? 1 : -1), c: st.start.c };
        const b = cb.current.board;
        if (to.r < 0 || to.c < 0 || to.r >= b.length || to.c >= (b[0]?.length ?? 0) || b[to.r][to.c].void) return;
        cb.current.onSwipe(st.start, to);
      },
      onFinalize: () => {
        const st = g.current;
        if (st.start && !st.swiped && st.moved < cb.current.size * 0.32) cb.current.onTap(st.start);
        g.current = { start: null, swiped: false, moved: 0 };
      },
    };
  }, []);
  const pan = usePanGesture(panConfig);

  const sig = useMemo(() => blockerSig(board), [board]);

  const tiles = useMemo(() => {
    const list: ReactElement[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = board[r][c].tile;
        if (!t) continue;
        const en = enter.get(t.id);
        list.push(
          <TileView
            key={t.id}
            id={t.id}
            color={t.color}
            special={t.special}
            ingredient={!!t.ingredient}
            r={r}
            c={c}
            size={size}
            enterR={en?.r}
            enterC={en?.c}
            enterPop={en?.pop}
            selected={same(selected, r, c)}
            hint={!!hint && (same(hint[0], r, c) || same(hint[1], r, c))}
          />,
        );
      }
    }
    return list;
  }, [board, rows, cols, size, enter, selected, hint]);

  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shakeX.value }] }));

  return (
    <Animated.View style={[{ width: W + 12, height: H + 12 }, shakeStyle]}>
      <LinearGradient
        colors={['rgba(255,255,255,0.35)', 'rgba(255,255,255,0.08)']}
        style={[StyleSheet.absoluteFill, styles.frame]}
      />
      <GestureDetector gesture={pan}>
        <View style={[styles.inner, { width: W, height: H }]}>
          <CellLayer sig={sig} board={board} size={size} overlay={false} />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip]}>
            {tiles}
          </View>
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <CellLayer sig={sig} board={board} size={size} overlay />
          </View>
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {effects.map((e) => {
              switch (e.kind) {
                case 'burst':
                  return (
                    <Burst key={e.key} r={e.r} c={e.c} size={size} color={e.color} special={e.special} ingredient={e.ingredient} lite={e.lite} />
                  );
                case 'link':
                  return <MatchLink key={e.key} r={e.r} c={e.c} len={e.len} dir={e.dir} color={e.color} size={size} />;
                case 'beam':
                  return <Beam key={e.key} r={e.r} c={e.c} dir={e.dir} size={size} rows={rows} cols={cols} />;
                case 'shock':
                  return <Shock key={e.key} r={e.r} c={e.c} size={size} radius={e.radius} />;
                case 'score':
                  return <ScorePopup key={e.key} x={e.x} y={e.y} value={e.value} color={e.color} mult={e.mult} />;
              }
            })}
          </View>
        </View>
      </GestureDetector>
      <ComboMeter count={comboCount} />
      {combo ? (
        <View pointerEvents="none" style={styles.comboLayer}>
          <ComboCallout key={combo.key} combo={combo.level} />
        </View>
      ) : null}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  frame: { borderRadius: 18, borderWidth: 2, borderColor: 'rgba(255,255,255,0.55)' },
  inner: { position: 'absolute', left: 6, top: 6 },
  clip: { overflow: 'hidden', borderRadius: 10 },
  comboLayer: { position: 'absolute', left: -40, right: -40, top: 0, bottom: 0 },
});
