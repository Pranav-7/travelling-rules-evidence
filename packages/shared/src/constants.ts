/** BN254 scalar field modulus. Every value that enters a circuit is reduced into this field. */
export const FIELD_MODULUS = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;

/** Tree depths. Must match the circuit. */
export const REGISTER_DEPTH = 5; // 32 live passes
export const UNITS_DEPTH = 5; // 32 lots in the custody file
export const RULES_DEPTH = 3; // 8 accepted (type, country) pairs per venue

/** Investor types on a pass. Illustrative categories only. */
export const KIND = { PROFESSIONAL: 1, COUNTERPARTY: 2, FAMILY_OFFICE: 3 } as const;
export const KIND_LABEL: Record<number, string> = { 1: 'Professional fund', 2: 'Eligible counterparty', 3: 'Family office' };

/** ISO 3166-1 numeric country codes. */
export const COUNTRY = { GB: 826, IE: 372, LU: 442 } as const;
export const COUNTRY_LABEL: Record<number, string> = { 826: 'United Kingdom', 372: 'Ireland', 442: 'Luxembourg' };
