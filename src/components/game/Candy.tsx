import { memo, type ReactElement } from 'react';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import type { CandyColor, SpecialType } from '@/types/contracts';

import { CANDY_PALETTE, RAINBOW_STOPS } from './theme';

function starPoints(cx: number, cy: number, R: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? R : r;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(2)},${(cy + rad * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

const STAR = starPoints(50, 54, 40, 20);
const HEX = '50,8 87,29 87,71 50,92 13,71 13,29';
const HEART = 'M50 88 C22 68 8 50 12 33 C16 16 38 11 50 28 C62 11 84 16 88 33 C92 50 78 68 50 88 Z';

type ShapeProps = { fill: string; stroke?: string; strokeWidth?: number };

/** Each colour has its own distinct, original silhouette. */
function shape(color: CandyColor, p: ShapeProps): ReactElement {
  switch (color) {
    case 'red':
      return <Path d={HEART} {...p} strokeLinejoin="round" />;
    case 'orange':
      return <Circle cx={50} cy={51} r={38} {...p} />;
    case 'yellow':
      return (
        <Polygon
          points={STAR}
          {...p}
          stroke={p.stroke ?? p.fill}
          strokeWidth={(p.strokeWidth ?? 0) + 7}
          strokeLinejoin="round"
        />
      );
    case 'green':
      return <Rect x={15} y={15} width={70} height={70} rx={20} {...p} />;
    case 'blue':
      return <Polygon points={HEX} {...p} strokeLinejoin="round" />;
    case 'purple':
      return <Ellipse cx={50} cy={50} rx={29} ry={41} transform="rotate(-28 50 50)" {...p} />;
  }
}

/** Decorative details drawn on top of the base silhouette (before gloss). */
function details(color: CandyColor): ReactElement | null {
  const pal = CANDY_PALETTE[color];
  switch (color) {
    case 'orange':
      return (
        <G opacity={0.55}>
          <Path d="M50 51 m-24 0 a24 24 0 1 1 48 0" stroke={pal.light} strokeWidth={5} fill="none" strokeLinecap="round" />
          <Path d="M50 51 m-12 0 a12 12 0 1 0 24 0" stroke={pal.light} strokeWidth={4} fill="none" strokeLinecap="round" />
        </G>
      );
    case 'blue':
      return (
        <G stroke={pal.light} strokeWidth={2} opacity={0.6} fill="none">
          <Polygon points="50,24 70,36 70,62 50,74 30,62 30,36" />
          <Path d="M50 8 L50 24 M87 29 L70 36 M87 71 L70 62 M50 92 L50 74 M13 71 L30 62 M13 29 L30 36" />
        </G>
      );
    case 'green':
      return <Rect x={26} y={26} width={48} height={48} rx={13} fill="none" stroke={pal.light} strokeWidth={3} opacity={0.5} />;
    case 'purple':
      return (
        <Ellipse
          cx={50}
          cy={50}
          rx={17}
          ry={29}
          transform="rotate(-28 50 50)"
          fill="none"
          stroke={pal.light}
          strokeWidth={3}
          opacity={0.45}
        />
      );
    case 'yellow':
      return <Circle cx={50} cy={55} r={9} fill={pal.light} opacity={0.5} />;
    default:
      return null;
  }
}

function gloss(): ReactElement {
  return (
    <G>
      <Ellipse cx={37} cy={32} rx={14} ry={8} fill="#FFFFFF" opacity={0.7} transform="rotate(-30 37 32)" />
      <Circle cx={62} cy={70} r={3.5} fill="#FFFFFF" opacity={0.45} />
    </G>
  );
}

function CandyBody({ color, special }: { color: CandyColor; special: SpecialType }) {
  const pal = CANDY_PALETTE[color];
  const gid = `cg-${color}`;
  const cid = `cc-${color}-${special}`;
  const isLine = special === 'lineH' || special === 'lineV';
  return (
    <>
      <Defs>
        <RadialGradient id={gid} cx="38%" cy="32%" r="75%">
          <Stop offset="0" stopColor={pal.light} />
          <Stop offset="0.5" stopColor={pal.base} />
          <Stop offset="1" stopColor={pal.dark} />
        </RadialGradient>
        {isLine ? <ClipPath id={cid}>{shape(color, { fill: '#000' })}</ClipPath> : null}
      </Defs>
      {/* soft drop shadow */}
      <G transform="translate(0 4)" opacity={0.25}>
        {shape(color, { fill: '#000' })}
      </G>
      {shape(color, { fill: `url(#${gid})`, stroke: pal.dark, strokeWidth: 2.5 })}
      {details(color)}
      {isLine ? (
        <G clipPath={`url(#${cid})`}>
          {[-1, 0, 1].map((i) =>
            special === 'lineH' ? (
              <Rect key={i} x={0} y={44 + i * 17} width={100} height={8} fill="#FFFFFF" opacity={0.88} />
            ) : (
              <Rect key={i} x={46 + i * 17} y={0} width={8} height={100} fill="#FFFFFF" opacity={0.88} />
            ),
          )}
        </G>
      ) : null}
      {gloss()}
    </>
  );
}

function Wrapped({ color }: { color: CandyColor }) {
  const pal = CANDY_PALETTE[color];
  return (
    <>
      <Defs>
        <RadialGradient id="glow-ring" cx="50%" cy="50%" r="50%">
          <Stop offset="0.6" stopColor="#FFF6B0" stopOpacity="0" />
          <Stop offset="0.85" stopColor="#FFF6B0" stopOpacity="0.85" />
          <Stop offset="1" stopColor="#FFF6B0" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Circle cx={50} cy={50} r={50} fill="url(#glow-ring)" />
      {/* wrapper twists */}
      <Path d="M18 50 L2 34 L6 50 L2 66 Z" fill={pal.base} stroke={pal.dark} strokeWidth={2} strokeLinejoin="round" />
      <Path d="M82 50 L98 34 L94 50 L98 66 Z" fill={pal.base} stroke={pal.dark} strokeWidth={2} strokeLinejoin="round" />
      <G transform="translate(14 14) scale(0.72)">
        <CandyBody color={color} special="none" />
      </G>
      <Circle cx={50} cy={50} r={40} fill="none" stroke="#FFFFFF" strokeWidth={3} strokeDasharray="6 5" opacity={0.9} />
    </>
  );
}

const SPRINKLES: { x: number; y: number; a: number; c: number }[] = [
  { x: 34, y: 30, a: 20, c: 0 },
  { x: 55, y: 26, a: -40, c: 1 },
  { x: 68, y: 40, a: 70, c: 2 },
  { x: 28, y: 50, a: -70, c: 3 },
  { x: 47, y: 45, a: 35, c: 4 },
  { x: 66, y: 60, a: -15, c: 5 },
  { x: 38, y: 66, a: 55, c: 1 },
  { x: 54, y: 72, a: -55, c: 3 },
  { x: 22, y: 38, a: 10, c: 5 },
  { x: 74, y: 52, a: -80, c: 0 },
  { x: 48, y: 58, a: 80, c: 2 },
  { x: 60, y: 48, a: 5, c: 4 },
];

function Rainbow() {
  return (
    <>
      <Defs>
        <RadialGradient id="orb" cx="40%" cy="35%" r="70%">
          <Stop offset="0" stopColor="#8A5638" />
          <Stop offset="0.6" stopColor="#5A321E" />
          <Stop offset="1" stopColor="#2E170C" />
        </RadialGradient>
        <LinearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
          {RAINBOW_STOPS.map((c, i) => (
            <Stop key={c} offset={String(i / (RAINBOW_STOPS.length - 1))} stopColor={c} />
          ))}
        </LinearGradient>
      </Defs>
      <Circle cx={50} cy={53} r={40} fill="#000" opacity={0.25} />
      <Circle cx={50} cy={50} r={40} fill="url(#orb)" stroke="url(#ring)" strokeWidth={6} />
      {SPRINKLES.map((s, i) => (
        <Rect
          key={i}
          x={s.x - 5}
          y={s.y - 1.8}
          width={10}
          height={3.6}
          rx={1.8}
          fill={RAINBOW_STOPS[s.c]}
          transform={`rotate(${s.a} ${s.x} ${s.y})`}
        />
      ))}
      {gloss()}
    </>
  );
}

function Cherry() {
  return (
    <>
      <Defs>
        <RadialGradient id="cherry" cx="35%" cy="30%" r="75%">
          <Stop offset="0" stopColor="#FF8FA0" />
          <Stop offset="0.5" stopColor="#D7263D" />
          <Stop offset="1" stopColor="#7A0A1C" />
        </RadialGradient>
      </Defs>
      <Path d="M34 60 C38 40 46 26 56 14 M66 58 C64 40 60 26 56 14" stroke="#3E7D25" strokeWidth={4.5} fill="none" strokeLinecap="round" />
      <Path d="M56 14 C66 6 82 8 88 16 C78 22 64 22 56 14 Z" fill="#5CC236" stroke="#2F6B1C" strokeWidth={2} />
      <Circle cx={33} cy={70} r={19} fill="url(#cherry)" stroke="#6A0716" strokeWidth={2} />
      <Circle cx={67} cy={68} r={19} fill="url(#cherry)" stroke="#6A0716" strokeWidth={2} />
      <Ellipse cx={27} cy={63} rx={6} ry={4} fill="#FFFFFF" opacity={0.7} transform="rotate(-30 27 63)" />
      <Ellipse cx={61} cy={61} rx={6} ry={4} fill="#FFFFFF" opacity={0.7} transform="rotate(-30 61 61)" />
    </>
  );
}

export interface CandyProps {
  color: CandyColor | null;
  special: SpecialType;
  ingredient?: boolean;
  size: number;
}

/** Pure static SVG candy. Memoised on primitive props so it never re-renders during animation. */
export const Candy = memo(function Candy({ color, special, ingredient, size }: CandyProps) {
  let body: ReactElement;
  if (ingredient) body = <Cherry />;
  else if (special === 'rainbow' || color == null) body = <Rainbow />;
  else if (special === 'bomb') body = <Wrapped color={color} />;
  else body = <CandyBody color={color} special={special} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      {body}
    </Svg>
  );
});
