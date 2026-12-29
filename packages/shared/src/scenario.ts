import { COUNTRY, KIND } from './constants';

/**
 * Everything in this file is fictional: the funds, the lenders, the venues, the
 * token, the amounts and the dates. The register and the prices are simulated.
 * Nothing here describes any real firm's systems or arrangements.
 */

const utc = (y: number, mo: number, d: number) => BigInt(Date.UTC(y, mo - 1, d, 23, 59) / 1000);

export const TOKEN = 'TGOV';

export type FirmKey = 'LARKFIELD' | 'THORNE' | 'BRAMLEY' | 'NORTHGATE' | 'SABLE' | 'ORRIN' | 'VANTAGE';

/** Firms with a pass in the issuer's register. Vantage Pool is a lender with no pass, so it is not in it. */
export const PASSES: Record<Exclude<FirmKey, 'VANTAGE'>, { kind: number; country: number; expiry: bigint }> = {
  LARKFIELD: { kind: KIND.PROFESSIONAL, country: COUNTRY.IE, expiry: utc(2028, 1, 31) },
  THORNE: { kind: KIND.PROFESSIONAL, country: COUNTRY.GB, expiry: utc(2027, 3, 31) },
  BRAMLEY: { kind: KIND.COUNTERPARTY, country: COUNTRY.GB, expiry: utc(2028, 6, 30) },
  NORTHGATE: { kind: KIND.COUNTERPARTY, country: COUNTRY.GB, expiry: utc(2028, 9, 30) },
  SABLE: { kind: KIND.COUNTERPARTY, country: COUNTRY.LU, expiry: utc(2028, 3, 31) },
  ORRIN: { kind: KIND.COUNTERPARTY, country: COUNTRY.GB, expiry: utc(2028, 5, 31) },
};

export const FIRM_NAME: Record<FirmKey, string> = {
  LARKFIELD: 'Larkfield Income Fund',
  THORNE: 'Thorne Partners Fund',
  BRAMLEY: 'Bramley Cash Fund',
  NORTHGATE: 'Northgate Credit',
  SABLE: 'Sable Lending',
  ORRIN: 'Orrin Capital',
  VANTAGE: 'Vantage Pool',
};
export const firmShort = (k: FirmKey) => FIRM_NAME[k].split(' ')[0];

/** Lots in the custody file at the opening. */
export const LOTS: { ref: string; holder: FirmKey; amount: bigint }[] = [
  { ref: 'LOT-1041', holder: 'LARKFIELD', amount: 5_000_000n },
  { ref: 'LOT-1042', holder: 'LARKFIELD', amount: 3_000_000n },
  { ref: 'LOT-1043', holder: 'THORNE', amount: 2_000_000n },
  { ref: 'LOT-1044', holder: 'BRAMLEY', amount: 4_000_000n },
];

export type VenueKey = 'HARBOUR' | 'QUAY';
export const VENUES: Record<VenueKey, { name: string; chain: number; accepts: { kind: number; country: number }[] }> = {
  HARBOUR: {
    name: 'Harbour Markets',
    chain: 0,
    accepts: [
      { kind: KIND.PROFESSIONAL, country: COUNTRY.GB },
      { kind: KIND.PROFESSIONAL, country: COUNTRY.IE },
      { kind: KIND.COUNTERPARTY, country: COUNTRY.GB },
    ],
  },
  QUAY: {
    name: 'Quay Finance',
    chain: 1,
    accepts: [
      { kind: KIND.PROFESSIONAL, country: COUNTRY.IE },
      { kind: KIND.PROFESSIONAL, country: COUNTRY.LU },
    ],
  },
};

/** Simulated price ($1.00 a token) and haircut (the discount a lender takes), set by the venue. */
export const PRICE_CENTS = 100n;
export const HAIRCUT_BPS = 500n;

export interface PledgeSpec {
  venue: VenueKey;
  holder: FirmKey;
  lot: string;
  lender: FirmKey;
}
export const PLEDGES: Record<string, PledgeSpec> = {
  c1: { venue: 'HARBOUR', holder: 'LARKFIELD', lot: 'LOT-1041', lender: 'NORTHGATE' },
  c2: { venue: 'QUAY', holder: 'LARKFIELD', lot: 'LOT-1042', lender: 'SABLE' },
  c4: { venue: 'HARBOUR', holder: 'THORNE', lot: 'LOT-1043', lender: 'NORTHGATE' },
  c5: { venue: 'HARBOUR', holder: 'LARKFIELD', lot: 'LOT-1042', lender: 'ORRIN' },
  c6: { venue: 'HARBOUR', holder: 'BRAMLEY', lot: 'LOT-1044', lender: 'VANTAGE' },
};
