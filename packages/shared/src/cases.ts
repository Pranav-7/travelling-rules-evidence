/** The five checks and the six cases, in the order the demo shows them. No dependencies: the UI imports this file too. */

export type Outcome = 'pass' | 'stopped' | 'refused';

export interface CheckSpec {
  tag: string;
  label: string;
  /** The circuit's assertions this line stands for. */
  asserts: string[];
}

export const CHECKS: CheckSpec[] = [
  { tag: 'Holder', label: 'Pass is live in the register', asserts: ['holder not in register', 'holder pass out of date'] },
  { tag: 'Venue', label: 'Investor type fits its rules', asserts: ['holder does not fit venue rules'] },
  { tag: 'Backing', label: 'Units match the custody file', asserts: ['units not in custody file', 'amount differs from custody file'] },
  { tag: 'Free', label: 'Not pledged anywhere else', asserts: ['units pledged elsewhere'] },
  { tag: 'Exit', label: 'Lender may take the token', asserts: ['lender may not receive token', 'lender pass out of date'] },
];

export interface CaseSpec {
  id: string;
  title: string;
  line: string;
  /** Chain time, unix seconds. */
  at: number;
  expected: Outcome;
  expectedReason?: string;
}

const utc = (mo: number, d: number, h: number, mi = 0) => Date.UTC(2027, mo - 1, d, h, mi) / 1000;

export const CASES: CaseSpec[] = [
  { id: 'c1', title: 'Pledge', line: 'Eligible fund borrows against 5m tokens', at: utc(3, 9, 10, 0), expected: 'pass' },
  { id: 'c2', title: 'Second chain', line: 'Same register, new venue, new proof', at: utc(3, 9, 11, 0), expected: 'pass' },
  { id: 'c3', title: 'Default', line: 'Lender takes delivery, already cleared', at: utc(4, 9, 9, 0), expected: 'pass' },
  {
    id: 'c4',
    title: 'Lapsed pass',
    line: 'Holder’s pass is out of date',
    at: utc(4, 12, 10, 0),
    expected: 'stopped',
    expectedReason: 'holder pass out of date',
  },
  {
    id: 'c5',
    title: 'Pledged twice',
    line: 'Same units, offered to a second lender',
    at: utc(4, 12, 10, 30),
    expected: 'stopped',
    expectedReason: 'units pledged elsewhere',
  },
  {
    id: 'c6',
    title: 'No exit',
    line: 'Lender isn’t allowed to receive the token',
    at: utc(4, 12, 11, 0),
    expected: 'stopped',
    expectedReason: 'lender may not receive token',
  },
];

/** When the fingerprints are first published. */
export const OPENING_AT = utc(3, 9, 8, 0);
/** Length of every loan in the demo. */
export const LOAN_DAYS = 30;
