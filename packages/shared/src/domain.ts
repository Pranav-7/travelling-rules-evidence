import { keccak256, toBytes, type Hex } from 'viem';
import { textField } from './fields';
import type { Poseidon2 } from './hash';

/**
 * A pass, issued when a firm is onboarded: the result of the checks, not the
 * client file. The register is the list of live passes. Lenders hold one too if
 * they may receive the token.
 */
export interface Pass {
  salt: bigint;
  /** Field form of the holder (or lender) reference. */
  holder: bigint;
  kind: number;
  country: number;
  /** Unix seconds. */
  expiry: bigint;
}

/** Must match `pass_leaf` in the circuit. */
export const passLeaf = (hash: Poseidon2, p: Pass) => hash([p.salt, p.holder, BigInt(p.kind), BigInt(p.country), p.expiry]);

/** One lot of tokenised units in the custody file. */
export interface Lot {
  salt: bigint;
  ref: string;
  holder: bigint;
  token: bigint;
  /** Whole tokens. */
  amount: bigint;
  /** The pledge the lot is locked for, or 0 when it is free. */
  lockedFor: bigint;
}

/** Must match `lot_leaf` in the circuit. */
export const lotLeaf = (hash: Poseidon2, l: Lot) => hash([l.salt, textField(l.ref), l.holder, l.token, l.amount, l.lockedFor]);

/** One (type, country) pair a venue accepts. Must match `rule_leaf` in the circuit. */
export const ruleLeaf = (hash: Poseidon2, venue: bigint, r: { kind: number; country: number }) => hash([venue, BigInt(r.kind), BigInt(r.country)]);

export const tokenId = (symbol: string): Hex => keccak256(toBytes(`token:${symbol}`));
