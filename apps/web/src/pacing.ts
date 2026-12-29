import type { Beat } from './types';

/** Reading time for automatic pacing: a pause, plus about three words a second. */
export const dwellMs = (b: Beat) => 1900 + b.text.split(/\s+/).length * 330;
