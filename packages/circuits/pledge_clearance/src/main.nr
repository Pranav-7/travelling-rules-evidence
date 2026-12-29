// The pledge proof: what a holder's wallet attaches when it pledges tokenised
// fund units on a lending venue.
//
// Statement proven (inputs not marked `pub` never leave the private side):
//
//   "The holder of these units has a live pass in the issuer's register; its
//    type and country are a pair this venue accepts; the units are in the
//    custody file, in exactly this amount; they are locked for this pledge and
//    no other; and the lender itself has a live pass, so it can take the token
//    if the loan goes bad."
//
// Every public input is assembled by the VenueDesk contract from its own state
// (the published fingerprints, the venue, the token, the lender, the amount and
// the pledge id it derives), so nobody can prove against inputs of their own
// choosing. The chain learns that the pledge is allowed. It does not learn who
// holds the units, their type, their country, or anything else in either file.

mod poseidon2;

global REGISTER_DEPTH: u32 = 5; // up to 32 live passes
global UNITS_DEPTH: u32 = 5; // up to 32 lots in the custody file
global RULES_DEPTH: u32 = 3; // up to 8 accepted (type, country) pairs per venue

/// One pass in the issuer's register: the result of its checks, not the client file.
pub fn pass_leaf(salt: Field, holder: Field, kind: Field, country: Field, expiry: Field) -> Field {
    poseidon2::hash([salt, holder, kind, country, expiry])
}

/// One lot of units in the custody file. `locked_for` is 0 when the lot is free.
pub fn lot_leaf(salt: Field, lot: Field, holder: Field, token: Field, amount: Field, locked_for: Field) -> Field {
    poseidon2::hash([salt, lot, holder, token, amount, locked_for])
}

/// One (type, country) pair a venue accepts.
pub fn rule_leaf(venue: Field, kind: Field, country: Field) -> Field {
    poseidon2::hash([venue, kind, country])
}

/// Recomputes a Merkle root from a leaf, its index and its sibling path.
pub fn compute_root<let D: u32>(leaf: Field, index: Field, path: [Field; D]) -> Field {
    let bits: [bool; D] = index.to_le_bits();
    let mut node = leaf;
    for i in 0..D {
        node = if !bits[i] {
            poseidon2::hash([node, path[i]])
        } else {
            poseidon2::hash([path[i], node])
        };
    }
    node
}

fn main(
    // Private: the holder's pass.
    pass_salt: Field,
    holder: Field,
    kind: Field,
    country: Field,
    expiry: u64,
    pass_index: Field,
    pass_path: [Field; REGISTER_DEPTH],
    // Private: where the holder's pair sits in the venue's rules.
    rule_index: Field,
    rule_path: [Field; RULES_DEPTH],
    // Private: the lot in the custody file.
    lot_salt: Field,
    lot: Field,
    lot_amount: u64,
    locked_for: Field,
    lot_index: Field,
    lot_path: [Field; UNITS_DEPTH],
    // Private: the lender's own pass.
    lender_salt: Field,
    lender_kind: Field,
    lender_country: Field,
    lender_expiry: u64,
    lender_index: Field,
    lender_path: [Field; REGISTER_DEPTH],
    // Public: assembled by the VenueDesk contract.
    register_root: pub Field,
    units_root: pub Field,
    rules_root: pub Field,
    venue: pub Field,
    token: pub Field,
    amount: pub u64,
    lender: pub Field,
    pledge_id: pub Field,
    now: pub u64,
) {
    // 1. HOLDER: the pass is in the live register, and in date.
    let pass = pass_leaf(pass_salt, holder, kind, country, expiry as Field);
    assert(compute_root(pass, pass_index, pass_path) == register_root, "holder not in register");
    assert(now <= expiry, "holder pass out of date");

    // 2. VENUE: the holder's type and country are a pair this venue accepts.
    let rule = rule_leaf(venue, kind, country);
    assert(compute_root(rule, rule_index, rule_path) == rules_root, "holder does not fit venue rules");

    // 3. BACKING: the units are in the custody file, held by the same holder, in this amount.
    let units = lot_leaf(lot_salt, lot, holder, token, lot_amount as Field, locked_for);
    assert(compute_root(units, lot_index, lot_path) == units_root, "units not in custody file");
    assert((lot_amount == amount) & (amount != 0), "amount differs from custody file");

    // 4. FREE: the custody file has the lot locked for this pledge and no other.
    assert(locked_for == pledge_id, "units pledged elsewhere");

    // 5. EXIT: the lender has a live pass of its own, so it may receive the token.
    let taker = pass_leaf(lender_salt, lender, lender_kind, lender_country, lender_expiry as Field);
    assert(compute_root(taker, lender_index, lender_path) == register_root, "lender may not receive token");
    assert(now <= lender_expiry, "lender pass out of date");
}
