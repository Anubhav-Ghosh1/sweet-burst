import type { GMAModule } from './gma';

export type { GMAModule };

/** Ads are not supported on web — always no-op. */
export function getGMA(): GMAModule | null {
  return null;
}
