import assert from 'node:assert/strict';
import type { CaseResult } from '../src/types';

const seen = (r: CaseResult, label: string) => r.seen.find((k) => k.label === label)?.value;

/** The figures on the labels and in the narration, checked against the run. */
export const facts = {
  /** Case 3 is a default: by then the lender knows who it lent to, but the chain still doesn't say. */
  secrets: ['Larkfield', 'Thorne', 'Bramley', 'Professional fund', 'Ireland', 'LOT-'],
  check(r: CaseResult[]) {
    assert.equal(seen(r[0], 'Lent'), '$4,750,000');
    assert.equal(seen(r[0], 'Pledged'), '5,000,000 TGOV');
    assert.equal(seen(r[1], 'Lent'), '$2,850,000');
    assert.equal(seen(r[1], 'Pledged'), '3,000,000 TGOV');
    assert.match(r[2].events[0].detail, /8 April 2027/);
    assert.equal(seen(r[2], 'Units'), '5,000,000 TGOV');
    assert.equal(r[3].checks[0].detail, 'ended 31 March 2027');
    for (const x of r.slice(3)) assert.equal(x.seen.length, 0, 'a stopped pledge sends nothing');
  },
};
