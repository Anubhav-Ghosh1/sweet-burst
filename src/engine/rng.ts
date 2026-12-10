/**
 * Seeded PRNG (mulberry32). Pure functions: state in, [value, newState] out.
 * State is an unsigned 32-bit integer stored as a JS number.
 */

export type RngState = number;

/** Normalise any number into a valid 32-bit rng state. */
export function seedRng(seed: number): RngState {
  return seed >>> 0;
}

/** Returns a float in [0, 1) and the advanced state. */
export function nextFloat(state: RngState): [number, RngState] {
  const s = (state + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const v = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [v, s];
}

/** Integer in [0, n). */
export function nextInt(state: RngState, n: number): [number, RngState] {
  const [v, s] = nextFloat(state);
  return [Math.floor(v * n), s];
}

/** Pick an element of a non-empty array. */
export function pick<T>(state: RngState, arr: readonly T[]): [T, RngState] {
  const [i, s] = nextInt(state, arr.length);
  return [arr[i], s];
}

/** Hash an integer into a well-mixed 32-bit seed (for deriving level seeds). */
export function hashInt(n: number): number {
  let h = (n ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * Small mutable wrapper used internally by the engine for convenience.
 * It is always created from, and written back to, an explicit state number,
 * so the engine as a whole stays deterministic and pure at its API boundary.
 */
export class Rng {
  constructor(public state: RngState) {}
  next(): number {
    const [v, s] = nextFloat(this.state);
    this.state = s;
    return v;
  }
  int(n: number): number {
    return Math.floor(this.next() * n);
  }
  range(min: number, maxInclusive: number): number {
    return min + this.int(maxInclusive - min + 1);
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  pick<T>(arr: readonly T[]): T {
    return arr[this.int(arr.length)];
  }
  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      const t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
    return arr;
  }
}
