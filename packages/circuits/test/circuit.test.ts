import { after, before, describe, it } from 'node:test';
import {
  COUNTRY,
  KIND,
  MerkleTree,
  REGISTER_DEPTH,
  RULES_DEPTH,
  UNITS_DEPTH,
  labelledSalt,
  lotLeaf,
  passLeaf,
  ruleLeaf,
  textField,
  type Lot,
  type Pass,
} from '@tre/shared';
import { ProofSystem, type PublicInputs, type Witness } from '../src/index';
import { kind, provesOnlyItself, refuses } from './harness';

const NOW = 1_800_000_000n;
const VENUE = 77n;
const TOKEN = 88n;
const PLEDGE = 99n;

interface Change {
  pass?: Partial<Pass>;
  lot?: Partial<Lot>;
  lender?: Partial<Pass>;
  pub?: Partial<PublicInputs>;
  /** Witness values that differ from what was published. */
  claim?: { pass?: Partial<Pass>; lot?: Partial<Lot>; lender?: Partial<Pass> };
}

describe('pledge_clearance circuit', () => {
  let p: ProofSystem;
  before(async () => void (p = await ProofSystem.create(kind)));
  after(() => p?.destroy());

  async function pledge(c: Change = {}): Promise<{ w: Witness; pub: PublicInputs }> {
    const hash = p.poseidon2;
    const pass: Pass = { salt: labelledSalt('a'), holder: textField('Holder'), kind: KIND.PROFESSIONAL, country: COUNTRY.IE, expiry: NOW + 1000n, ...c.pass };
    const lender: Pass = {
      salt: labelledSalt('b'),
      holder: textField('Lender'),
      kind: KIND.COUNTERPARTY,
      country: COUNTRY.GB,
      expiry: NOW + 1000n,
      ...c.lender,
    };
    const lot: Lot = { salt: labelledSalt('c'), ref: 'LOT-1', holder: textField('Holder'), token: TOKEN, amount: 5_000_000n, lockedFor: PLEDGE, ...c.lot };
    const register = await MerkleTree.create(hash, REGISTER_DEPTH);
    await register.set(3, await passLeaf(hash, pass));
    await register.set(9, await passLeaf(hash, lender));
    const units = await MerkleTree.create(hash, UNITS_DEPTH);
    await units.set(5, await lotLeaf(hash, lot));
    const rules = await MerkleTree.create(hash, RULES_DEPTH);
    await rules.set(0, await ruleLeaf(hash, VENUE, { kind: KIND.PROFESSIONAL, country: COUNTRY.GB }));
    await rules.set(1, await ruleLeaf(hash, VENUE, { kind: KIND.PROFESSIONAL, country: COUNTRY.IE }));
    return {
      w: {
        pass: { ...pass, ...c.claim?.pass },
        passWitness: register.witness(3),
        ruleIndex: 1,
        rulePath: rules.witness(1).path,
        lot: { ...lot, ...c.claim?.lot },
        lotWitness: units.witness(5),
        lenderPass: { ...lender, ...c.claim?.lender },
        lenderWitness: register.witness(9),
      },
      pub: {
        registerRoot: register.root,
        unitsRoot: units.root,
        rulesRoot: rules.root,
        venue: VENUE,
        token: TOKEN,
        amount: 5_000_000n,
        lender: textField('Lender'),
        pledgeId: PLEDGE,
        now: NOW,
        ...c.pub,
      },
    };
  }

  it('accepts a pledge that meets all five rules', async () => void (await pledge().then(({ w, pub }) => p.check(w, pub))));
  it('accepts a pass on its last second', async () => void (await pledge({ pass: { expiry: NOW } }).then(({ w, pub }) => p.check(w, pub))));
  it('refuses a pass the issuer never published', async () => refuses(p, await pledge({ claim: { pass: { expiry: NOW + 9999n } } }), 'holder not in register'));
  it('refuses a pass that has run out', async () => refuses(p, await pledge({ pass: { expiry: NOW - 1n } }), 'holder pass out of date'));
  it('refuses a type the venue does not take', async () => refuses(p, await pledge({ pass: { kind: KIND.FAMILY_OFFICE } }), 'holder does not fit venue rules'));
  it('refuses rules from another venue', async () => refuses(p, await pledge({ pub: { venue: 78n } }), 'holder does not fit venue rules'));
  it('refuses units that belong to someone else', async () => refuses(p, await pledge({ lot: { holder: textField('Other') } }), 'units not in custody file'));
  it('refuses an amount that is not in the custody file', async () =>
    refuses(p, await pledge({ pub: { amount: 6_000_000n } }), 'amount differs from custody file'));
  it('refuses units locked for another pledge', async () => refuses(p, await pledge({ lot: { lockedFor: 98n } }), 'units pledged elsewhere'));
  it('refuses units nobody has locked', async () => refuses(p, await pledge({ lot: { lockedFor: 0n } }), 'units pledged elsewhere'));
  it('refuses a lie about the lock', async () =>
    refuses(p, await pledge({ lot: { lockedFor: 98n }, claim: { lot: { lockedFor: PLEDGE } } }), 'units not in custody file'));
  it('refuses a lender with no pass', async () => refuses(p, await pledge({ pub: { lender: textField('Stranger') } }), 'lender may not receive token'));
  it('refuses a lender whose pass has run out', async () => refuses(p, await pledge({ lender: { expiry: NOW - 1n } }), 'lender pass out of date'));
  it('makes a proof that verifies for this pledge only', async () => provesOnlyItself(p, await pledge()));
});
