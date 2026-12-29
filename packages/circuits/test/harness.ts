import assert from 'node:assert/strict';
import { ProofSystem, UnprovableStatementError, publicInputsOf, type PublicInputs, type Witness } from '../src/index';

export const kind = process.env.PROOF_SYSTEM === 'dev' ? 'dev' : 'ultrahonk';

export async function refuses(p: ProofSystem, s: { w: Witness; pub: PublicInputs }, reason: string) {
  await assert.rejects(p.check(s.w, s.pub), (e: unknown) => {
    assert.ok(e instanceof UnprovableStatementError, String(e));
    assert.equal(e.reason, reason);
    return true;
  });
}

/** A real proof verifies for its own inputs, in the order the contract uses, and for no others. */
export async function provesOnlyItself(p: ProofSystem, s: { w: Witness; pub: PublicInputs }) {
  const g = await p.prove(s.w, s.pub);
  assert.deepEqual(g.publicInputs, publicInputsOf(s.pub));
  assert.equal(await p.verify(g), true);
  for (let i = 0; i < g.publicInputs.length; i++) {
    const publicInputs = [...g.publicInputs];
    publicInputs[i] = `0x${(BigInt(publicInputs[i]) + 1n).toString(16).padStart(64, '0')}`;
    const ok = await p.verify({ proof: g.proof, publicInputs }).catch(() => false);
    assert.equal(ok, false, `still verifies with input ${i} changed`);
  }
}
