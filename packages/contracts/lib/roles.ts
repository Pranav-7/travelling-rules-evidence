import type { Address } from 'viem';

/** Which of the local chain's pre-funded test accounts plays which part. */
export const ACCOUNT = {
  issuer: 0,
  venue: 1,
  NORTHGATE: 2,
  SABLE: 3,
  ORRIN: 4,
  VANTAGE: 5,
  /** One-use accounts for pledges: the address says nothing about the holder. */
  pledge: { c1: 6, c2: 7, c4: 8, c5: 9, c6: 9 },
} as const;

/** VenueDesk(issuer, venueOperator, verifier). */
export const constructorArgs = (verifier: Address, address: (i: number) => Address): unknown[] => [address(ACCOUNT.issuer), address(ACCOUNT.venue), verifier];
