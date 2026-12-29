# Rules that travel

Proof of concept: a pledge of tokenised fund units proves it is allowed, on any venue and any chain, without saying who holds the units.

A fund holds tokenised units and wants to borrow against them on a lending venue its issuer doesn't run. The venue needs to know the pledge is allowed. This prototype lets the pledge carry that answer as one zero-knowledge proof (a proof that shows a rule holds without showing the data behind it). The issuer's register is never opened.

This is an independent proof of concept. It is not affiliated with any firm. Every party, figure and date in it is fictional.

## Run it

```
npm start
```

You need Node.js 20.10 or newer. The first start takes a minute or two: it installs packages, builds the circuit and its on-chain verifier, and compiles the contract. After that it takes a few seconds. The page opens at http://127.0.0.1:3000. More in [HOW_TO_RUN.md](HOW_TO_RUN.md).

## The cases

|                      | What happens                                                                 | Result             |
| -------------------- | ---------------------------------------------------------------------------- | ------------------ |
| **01 Pledge**        | An eligible fund borrows against 5m tokens                                   | Loan opens         |
| **02 Second chain**  | The same register supports a second venue, with a new proof                  | Loan opens         |
| **03 Default**       | The first loan goes unpaid and the lender takes the units, with no new check | Delivered          |
| **04 Lapsed pass**   | The holder's pass ended on 31 March                                          | No proof can exist |
| **05 Pledged twice** | The units are already locked for a pledge on the other chain                 | No proof can exist |
| **06 No exit**       | The lender has no pass of its own                                            | No proof can exist |

Everything on screen is a real result. When the walkthrough reaches one of these, the proof is made and the transaction runs on the local chains at that moment.

## Who is in it

- **The issuer**: keeps the register of passes (who may hold the token) and the custody file (whose units are whose, and what each lot is locked for)
- **Harbour Markets and Quay Finance**: two lending venues on two local chains, each with its own published rules
- **Larkfield, Thorne, Bramley**: funds that hold the token
- **Northgate, Sable, Orrin, Vantage**: lenders. Vantage has no pass, so it could not receive the token

## How it works

1. The issuer publishes two fingerprints (Merkle roots) to both chains: the register and the custody file. Each venue publishes one of its rules.
2. The holder offers units from a one-use account. The custody file locks the lot for that pledge id, and only that one.
3. The wallet makes one proof with five rules in it: live pass, right type for this venue, units match the custody file, locked for this pledge only, and the lender could receive the token.
4. The venue's contract puts together the public inputs itself, from what was published, and runs the verifier. If it holds, the cash moves. If not, nothing does.
5. The pledge id covers the caller, the venue, the lender and the amount, so a proof can't be copied by someone else or reused for another loan or another chain.

**On the ledger:** Fingerprints, a one-use account, the lender, the amount, the loan and the proof.

**Never on the ledger:** Who holds the units, their type, their country, their pass, the custody lot, and everything else in both files.

## What's in the repository

```
packages/circuits    pledge_clearance: the rules, in Noir, and the prover
packages/contracts   VenueDesk.sol, and the verifier generated from the circuit
packages/shared      records, Merkle trees, the checks, the cases and the fictional data
apps/demo            plays every party, runs the cases, serves the API
apps/web             the 3D walkthrough
```

If you want to read one file, read `packages/circuits/pledge_clearance/src/main.nr`. It is the whole statement, in order, with comments.

## Tests

```
npm test             circuit, contract and end to end, with real proofs
npm run test:fast    the same, with stand-in proofs
npm run typecheck
```

The circuit tests break each rule one at a time and check that it is that rule that stops the proof. They also change every public input in turn and check that a real proof stops verifying. The end-to-end test runs every one of the cases, replays the proofs, and checks that the lines spoken in the walkthrough match what happened.

## What it doesn't do

- The proof shows a pledge matches the register. It does not show the register is right. That still rests on the issuer.
- A lender with its own client relationship knows who it is lending to, and still does its own checks.
- Double pledging is caught by the custody file. If the token could be locked somewhere the custodian doesn't see, that place would need to publish a lock too.
- Price and haircut are simulated and set by the venue. The proof says nothing about them.
- Selling collateral after a default, topping up a loan and partial repayment are not built.
- It is a prototype. The circuit and contract have not been audited, and everything runs on two local chains.

## Built with

Noir 1.0 and Barretenberg (UltraHonk proofs), Solidity 0.8.28, a local Hardhat node, viem, Fastify, React and three.js.

MIT licence. Pranav Shinde, 2026.
