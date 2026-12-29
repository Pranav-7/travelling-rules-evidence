import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Hex } from 'viem';
import { fieldHex, tokenId, toField } from '@tre/shared';
import { ACCOUNT } from '../lib/index';
import { Harness } from './harness';

describe('VenueDesk', () => {
  const h = new Harness();
  const TOKEN = tokenId('TGOV');
  const [REG, UNITS, RULES] = [111n, 222n, 333n].map(fieldHex);
  const NONCE = fieldHex(7n);
  const BORROWER = ACCOUNT.pledge.c1;

  /** The inputs the contract should assemble, built here independently. */
  const inputs = async (provedAt: bigint, o: { borrower?: number; amount?: bigint; nonce?: Hex; register?: Hex } = {}) => {
    const amount = o.amount ?? 1000n;
    const lender = h.address(ACCOUNT.NORTHGATE);
    return [
      o.register ?? REG,
      UNITS,
      RULES,
      fieldHex(toField(await h.read<Hex>('venue'))),
      fieldHex(toField(TOKEN)),
      fieldHex(amount),
      await h.read<Hex>('lenderField', [lender]),
      await h.read<Hex>('pledgeIdOf', [h.address(o.borrower ?? BORROWER), lender, TOKEN, amount, o.nonce ?? NONCE]),
      fieldHex(provedAt),
    ];
  };
  const open = (provedAt: bigint, proof: Hex, o: { by?: number; amount?: bigint; nonce?: Hex } = {}) =>
    h.call(o.by ?? BORROWER, 'open', [h.address(ACCOUNT.NORTHGATE), TOKEN, o.amount ?? 1000n, o.nonce ?? NONCE, provedAt, proof]);

  before(() => h.start(8621));
  after(() => h.chain?.kill());

  it('only the issuer and the venue publish their own fingerprints', async () => {
    assert.equal(await h.call(BORROWER, 'publishRegister', [REG]), 'NotIssuer');
    assert.equal(await h.call(ACCOUNT.venue, 'publishUnits', [UNITS]), 'NotIssuer');
    assert.equal(await h.call(ACCOUNT.issuer, 'publishRules', [RULES]), 'NotVenue');
  });
  it('opens nothing until all three are published', async () => {
    assert.equal(await open(await h.now(), '0x'), 'NotReady');
    assert.equal(await h.call(ACCOUNT.issuer, 'publishRegister', [REG]), 'ok');
    assert.equal(await h.call(ACCOUNT.issuer, 'publishUnits', [UNITS]), 'ok');
    assert.equal(await h.call(ACCOUNT.venue, 'publishRules', [RULES]), 'ok');
    assert.equal(await h.call(ACCOUNT.venue, 'setTerms', [100n, 500n]), 'ok');
  });
  it('checks the lender has the cash', async () => {
    const t = await h.now();
    assert.equal(await open(t, h.proof(await inputs(t))), 'LenderShortOfCash');
    assert.equal(await h.call(ACCOUNT.venue, 'depositCash', [h.address(ACCOUNT.NORTHGATE), 1_000_000n]), 'ok');
  });
  it('refuses a bad proof, and a proof for other inputs', async () => {
    const t = await h.now();
    assert.equal(await open(t, '0x1234'), 'InvalidProof');
    assert.equal(await open(t, h.proof(await inputs(t, { register: fieldHex(112n) }))), 'InvalidProof');
    assert.equal(await open(t, h.proof(await inputs(t)), { amount: 2000n }), 'InvalidProof');
  });
  it('refuses a proof lifted by someone else', async () => {
    const t = await h.now();
    assert.equal(await open(t, h.proof(await inputs(t)), { by: ACCOUNT.pledge.c2 }), 'InvalidProof');
  });
  it('refuses an old proof, and one from the future', async () => {
    const t = await h.now();
    assert.equal(await open(t + 3600n, h.proof(await inputs(t + 3600n))), 'ProofFromFuture');
    await h.wait(16 * 60);
    assert.equal(await open(t, h.proof(await inputs(t))), 'ProofTooOld');
  });
  it('opens a loan: cash moves by price and haircut, once', async () => {
    const t = await h.now();
    const proof = h.proof(await inputs(t));
    assert.equal(await open(t, proof), 'ok');
    assert.equal(await h.read<bigint>('cashOf', [h.address(BORROWER)]), 95_000n);
    assert.equal(await h.read<bigint>('cashOf', [h.address(ACCOUNT.NORTHGATE)]), 905_000n);
    assert.equal(await open(t, proof), 'PledgeAlreadyUsed');
    assert.deepEqual(await h.read<Hex[]>('inputsOf', [0n]), await inputs(t));
  });
  it('a later fingerprint does not change what an old loan replays against', async () => {
    const before = await h.read<Hex[]>('inputsOf', [0n]);
    assert.equal(await h.call(ACCOUNT.issuer, 'publishRegister', [fieldHex(999n)]), 'ok');
    assert.deepEqual(await h.read<Hex[]>('inputsOf', [0n]), before);
    assert.equal(await h.call(ACCOUNT.issuer, 'publishRegister', [REG]), 'ok');
  });
  it('only the lender takes delivery, and only after the due date', async () => {
    assert.equal(await h.call(ACCOUNT.NORTHGATE, 'takeDelivery', [0n]), 'NotDueYet');
    await h.wait(31 * 86400);
    assert.equal(await h.call(ACCOUNT.SABLE, 'takeDelivery', [0n]), 'NotLender');
    assert.equal(await h.call(ACCOUNT.NORTHGATE, 'takeDelivery', [0n]), 'ok');
    assert.equal(await h.read<bigint>('tokensOf', [TOKEN, h.address(ACCOUNT.NORTHGATE)]), 1000n);
    assert.equal(await h.call(ACCOUNT.NORTHGATE, 'takeDelivery', [0n]), 'LoanNotOpen');
  });
  it('a repaid loan cannot be taken', async () => {
    const t = await h.now();
    const nonce = fieldHex(8n);
    assert.equal(await open(t, h.proof(await inputs(t, { nonce })), { nonce }), 'ok');
    assert.equal(await h.call(ACCOUNT.NORTHGATE, 'repay', [1n]), 'NotBorrower');
    assert.equal(await h.call(BORROWER, 'repay', [1n]), 'ok');
    await h.wait(31 * 86400);
    assert.equal(await h.call(ACCOUNT.NORTHGATE, 'takeDelivery', [1n]), 'LoanNotOpen');
  });
});
