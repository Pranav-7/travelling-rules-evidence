import type { InputMap } from '@noir-lang/noir_js';
import type { Hex } from 'viem';
import { fieldHex, textField, type Lot, type MembershipWitness, type Pass } from '@tre/shared';

export const CIRCUIT = 'pledge_clearance';

/** Public inputs, in the order the circuit (and VenueDesk.inputsOf) declare them. */
export interface PublicInputs {
  registerRoot: bigint;
  unitsRoot: bigint;
  rulesRoot: bigint;
  venue: bigint;
  token: bigint;
  amount: bigint;
  lender: bigint;
  pledgeId: bigint;
  now: bigint;
}

/** What never leaves the private side. */
export interface Witness {
  pass: Pass;
  passWitness: MembershipWitness;
  ruleIndex: number;
  rulePath: bigint[];
  lot: Lot;
  lotWitness: MembershipWitness;
  lenderPass: Pass;
  lenderWitness: MembershipWitness;
}

export const ASSERTIONS = [
  'holder not in register',
  'holder pass out of date',
  'holder does not fit venue rules',
  'units not in custody file',
  'amount differs from custody file',
  'units pledged elsewhere',
  'lender may not receive token',
  'lender pass out of date',
] as const;

export function publicInputsOf(p: PublicInputs): Hex[] {
  return [p.registerRoot, p.unitsRoot, p.rulesRoot, p.venue, p.token, p.amount, p.lender, p.pledgeId, p.now].map(fieldHex);
}

export function inputMap(w: Witness, p: PublicInputs): InputMap {
  return {
    pass_salt: fieldHex(w.pass.salt),
    holder: fieldHex(w.pass.holder),
    kind: fieldHex(BigInt(w.pass.kind)),
    country: fieldHex(BigInt(w.pass.country)),
    expiry: w.pass.expiry.toString(),
    pass_index: fieldHex(BigInt(w.passWitness.leafIndex)),
    pass_path: w.passWitness.path.map(fieldHex),
    rule_index: fieldHex(BigInt(w.ruleIndex)),
    rule_path: w.rulePath.map(fieldHex),
    lot_salt: fieldHex(w.lot.salt),
    lot: fieldHex(textField(w.lot.ref)),
    lot_amount: w.lot.amount.toString(),
    locked_for: fieldHex(w.lot.lockedFor),
    lot_index: fieldHex(BigInt(w.lotWitness.leafIndex)),
    lot_path: w.lotWitness.path.map(fieldHex),
    lender_salt: fieldHex(w.lenderPass.salt),
    lender_kind: fieldHex(BigInt(w.lenderPass.kind)),
    lender_country: fieldHex(BigInt(w.lenderPass.country)),
    lender_expiry: w.lenderPass.expiry.toString(),
    lender_index: fieldHex(BigInt(w.lenderWitness.leafIndex)),
    lender_path: w.lenderWitness.path.map(fieldHex),
    register_root: fieldHex(p.registerRoot),
    units_root: fieldHex(p.unitsRoot),
    rules_root: fieldHex(p.rulesRoot),
    venue: fieldHex(p.venue),
    token: fieldHex(p.token),
    amount: p.amount.toString(),
    lender: fieldHex(p.lender),
    pledge_id: fieldHex(p.pledgeId),
    now: p.now.toString(),
  };
}
