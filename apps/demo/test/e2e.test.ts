import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ChildProcess } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { startLocalChain } from '@tre/contracts';
import { CASES, CHECKS } from '@tre/shared';
import { Demo } from '../src/demo';
import type { AuditResult, CaseResult } from '../src/types';
import { SHORT } from '../../web/src/firm/story';
import { views } from '../../web/src/firm/scene';
import { facts } from './facts';

const proofSystem = process.env.PROOF_SYSTEM === 'dev' ? 'dev' : 'ultrahonk';
const CHAINS = [
  { key: 'chainA', id: 31337 },
  { key: 'chainB', id: 31338 },
];

describe(`every case, end to end (${proofSystem} proofs)`, () => {
  const chains: ChildProcess[] = [];
  let demo: Demo;
  let results: CaseResult[];
  let audit: AuditResult[];

  before(async () => {
    const started = await Promise.all(CHAINS.map((c, i) => startLocalChain(8631 + i, c.id)));
    chains.push(...started.map((s) => s.process));
    demo = await Demo.start({ rpcUrls: started.map((s) => s.url), proofSystem });
    results = await demo.runAll();
    audit = await demo.audit();
  });
  after(async () => {
    await demo?.stop();
    chains.forEach((c) => c.kill());
  });

  for (const [i, spec] of CASES.entries()) {
    it(`${spec.id}: ${spec.title} -> ${spec.expected}${spec.expectedReason ? ` (${spec.expectedReason})` : ''}`, () => {
      const r = results[i];
      assert.equal(r.id, spec.id);
      assert.equal(r.outcome, spec.expected, JSON.stringify(r.events, null, 1));
      assert.equal(r.reason, spec.expectedReason);
      assert.equal(r.checks.length, CHECKS.length);
      if (spec.expected === 'stopped') assert.equal(r.checks.filter((c) => c.status === 'fail').length, 1);
      else assert.ok(r.checks.every((c) => c.status === 'pass'));
      if (r.proof && proofSystem === 'ultrahonk') assert.ok(r.proof.bytes > 1000);
    });
  }

  it('every recorded proof replays from the ledger alone', () => {
    assert.ok(audit.length > 0);
    for (const a of audit) assert.ok(a.ok, JSON.stringify(a, null, 1));
  });

  it('what each side sees never shows a private value on the shared side', () => {
    for (const r of results) {
      const shared = r.seen.map((k) => k.value).join('\n');
      for (const secret of facts.secrets) assert.ok(!shared.includes(secret), `${r.id} shows "${secret}" to the shared side`);
    }
  });

  it('every line about the technical side has a step to show, with real values in it', async () => {
    const { setup } = await demo.state();
    for (const b of SHORT.filter((x) => x.tech !== undefined)) {
      const step = (b.case === undefined ? setup : results[b.case].tech)[b.tech!];
      assert.ok(step, `no technical step for: ${b.text}`);
      assert.ok(step.rows.length > 0 && step.rows.every((r) => r.value && !/undefined|NaN/.test(r.value)), JSON.stringify(step));
    }
    // Every line of a case, except the one that compares the two sides, has its technical step.
    for (const b of SHORT) if (b.case !== undefined && !b.sees) assert.ok(b.tech !== undefined, b.text);
  });

  it('the figures spoken in the walkthrough are what really happened', () => facts.check(results));
});

describe('the walkthrough', () => {
  it('every line has its picture, and every case is told in order', () => {
    for (const b of SHORT) assert.ok(views[b.view], `no picture called ${b.view}`);
    const told = SHORT.flatMap((b) => (b.case === undefined ? [] : [b.case]));
    assert.deepEqual(
      [...new Set(told)],
      CASES.map((_, i) => i),
    );
    assert.deepEqual(
      told,
      [...told].sort((a, b) => a - b),
    );
  });

  it('a line is only marked good or bad if its case ended that way', () => {
    for (const b of SHORT.filter((x) => x.stamp && x.case !== undefined && x.tone)) {
      assert.equal(b.tone === 'ok', CASES[b.case!].expected === 'pass', b.text);
    }
  });

  it('is about three minutes long', () => {
    const words = SHORT.reduce((n, b) => n + b.text.split(/\s+/).length, 0);
    assert.ok(words >= 400 && words <= 500, `${words} words`);
    assert.ok(SHORT.length >= 20 && SHORT.length <= 23, `${SHORT.length} lines`);
  });

  it('NARRATION_SHORT.md has every line, word for word and in order', () => {
    const doc = readFileSync(new URL('../../../NARRATION_SHORT.md', import.meta.url), 'utf8');
    let from = 0;
    for (const b of SHORT) {
      const at = doc.indexOf(b.text, from);
      assert.ok(at >= 0, `missing or out of order: ${b.text}`);
      from = at + b.text.length;
    }
  });
});
