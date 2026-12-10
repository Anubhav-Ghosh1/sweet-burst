import { getEpisodeName, getEpisodeTheme } from '@/engine';
import { TOTAL_LEVELS } from '@/types/contracts';

export const LEVELS_PER_EPISODE = 15;
export const TOTAL_EPISODES = Math.ceil(TOTAL_LEVELS / LEVELS_PER_EPISODE);

export const episodeOf = (level: number) => Math.ceil(level / LEVELS_PER_EPISODE);
export const episodeRange = (ep: number): [number, number] => [
  (ep - 1) * LEVELS_PER_EPISODE + 1,
  Math.min(TOTAL_LEVELS, ep * LEVELS_PER_EPISODE),
];

export interface EpisodeVisual {
  name: string;
  /** top -> bottom background gradient for the chunk */
  bg: [string, string];
  /** road + node accent */
  accent: string;
  /** secondary decorative colour */
  accent2: string;
  emoji?: string;
}

const FALLBACK: { bg: [string, string]; accent: string; accent2: string }[] = [
  { bg: ['#FFD1E8', '#FF9BCB'], accent: '#FF4FA3', accent2: '#FFC83D' },
  { bg: ['#C7F9E3', '#7EE0B8'], accent: '#16A34A', accent2: '#FF6FB5' },
  { bg: ['#D6E9FF', '#93C5FD'], accent: '#2563EB', accent2: '#FFC83D' },
  { bg: ['#FFF1C7', '#FFD86B'], accent: '#F59E0B', accent2: '#8B5CF6' },
  { bg: ['#EBD9FF', '#C4A1FF'], accent: '#7C3AED', accent2: '#4ADE80' },
  { bg: ['#FFE0CC', '#FFB088'], accent: '#EA580C', accent2: '#38BDF8' },
];

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/** Pull hex colours (in declaration order) out of whatever shape the engine returns. */
function collectColors(v: unknown, out: string[], depth = 0): void {
  if (depth > 3 || v == null) return;
  if (typeof v === 'string') {
    if (HEX.test(v)) out.push(v);
    return;
  }
  if (Array.isArray(v)) {
    v.forEach((x) => collectColors(x, out, depth + 1));
    return;
  }
  if (typeof v === 'object') Object.values(v as Record<string, unknown>).forEach((x) => collectColors(x, out, depth + 1));
}

function findEmoji(v: unknown): string | undefined {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const o = v as Record<string, unknown>;
    for (const k of ['emoji', 'icon', 'symbol']) if (typeof o[k] === 'string') return o[k] as string;
  }
  return undefined;
}

const cache = new Map<number, EpisodeVisual>();

export function getEpisodeVisual(ep: number): EpisodeVisual {
  const hit = cache.get(ep);
  if (hit) return hit;
  const fb = FALLBACK[(ep - 1) % FALLBACK.length];
  let name = `Episode ${ep}`;
  let colors: string[] = [];
  let emoji: string | undefined;
  try {
    name = getEpisodeName(ep) || name;
  } catch {}
  try {
    const raw: unknown = getEpisodeTheme(ep);
    collectColors(raw, colors);
    emoji = findEmoji(raw);
  } catch {
    colors = [];
  }
  const vis: EpisodeVisual = {
    name,
    bg: colors.length >= 2 ? [colors[0], colors[1]] : fb.bg,
    accent: colors[2] ?? fb.accent,
    accent2: colors[3] ?? fb.accent2,
    emoji,
  };
  cache.set(ep, vis);
  return vis;
}
