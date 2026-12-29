import { Color } from 'three';

export type Theme = 'paper' | 'slate';
export type Tone = 'ok' | 'bad' | 'warn' | 'dim' | 'on';

/** Colours of the 3D scene. Materials are named, so a theme change repaints the scene in place. */
const PAPER = {
  floor: '#F1EADD',
  line: '#D9CDB8',
  card: '#FBF7EF',
  cream: '#EFE4D0',
  navy: '#14213D',
  steel: '#55607A',
  rust: '#A5622A',
  tan: '#DDB377',
  green: '#1E7A55',
  mint: '#9CC9B2',
  red: '#B5432E',
  glass: '#8FB0C4',
  white: '#FFFFFF',
};
const SLATE: typeof PAPER = {
  floor: '#EDF1F2',
  line: '#CFD9DB',
  card: '#FFFFFF',
  cream: '#DDE6E8',
  navy: '#26343A',
  steel: '#6C8087',
  rust: '#B0703A',
  tan: '#E0BE8A',
  green: '#0B8A73',
  mint: '#9AD3C6',
  red: '#BF4637',
  glass: '#8CC4C4',
  white: '#FFFFFF',
};
export type Paint = keyof typeof PAPER;
export const palette = (t: Theme) => (t === 'paper' ? PAPER : SLATE);

export const TONE_PAINT: Record<Exclude<Tone, 'dim'>, Paint> = { ok: 'green', bad: 'red', warn: 'tan', on: 'rust' };
export const colour = (t: Theme, p: Paint) => new Color(palette(t)[p]);
