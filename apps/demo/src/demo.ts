import { keccak256, toBytes, type Hex } from 'viem';
import {
  CASES,
  COUNTRY_LABEL,
  FIRM_NAME,
  HAIRCUT_BPS,
  KIND_LABEL,
  LOTS,
  MerkleTree,
  OPENING_AT,
  PASSES,
  PLEDGES,
  PRICE_CENTS,
  REGISTER_DEPTH,
  RULES_DEPTH,
  TOKEN,
  UNITS_DEPTH,
  VENUES,
  fieldHex,
  firmShort,
  formatMinorUnits,
  labelledSalt,
  lotLeaf,
  passLeaf,
  ruleLeaf,
  textField,
  toField,
  tokenId,
  type CaseSpec,
  type FirmKey,
  type Lot,
  type Pass,
  type PledgeSpec,
  type VenueKey,
} from '@tre/shared';
import { ACCOUNT, testAccount } from '@tre/contracts';
import { ProofSystem, UnprovableStatementError, type PublicInputs, type Witness } from '@tre/circuits';
import { ChainSession, proofMeta, short } from './chain';
import { checkResults } from './checks';
import { codeAt, failStep, inputsStep, priv, proofStep, pub as shown, row, txStep } from './tech';
import type { AuditResult, CaseResult, DemoState, KV, TechStep, TimelineEvent } from './types';

const tokens = (n: bigint) => `${n.toLocaleString('en-GB')} ${TOKEN}`;
const cash = (cents: bigint) => `$${formatMinorUnits(cents).replace(/\.00$/, '')}`;
const day = (t: bigint) => new Date(Number(t) * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const LENDERS: FirmKey[] = ['NORTHGATE', 'SABLE', 'ORRIN', 'VANTAGE'];

/**
 * Plays every part: the issuer (register and custody file), two venues on two
 * chains, the holders' wallets, the lenders and the auditor.
 */
export class Demo {
  readonly cases: CaseResult[] = [];
  /** The issuer's register of passes, and its custody file. Neither leaves this process. */
  private register!: MerkleTree;
  private units!: MerkleTree;
  private passes = new Map<FirmKey, { pass: Pass; index: number }>();
  private lots = new Map<string, { lot: Lot; index: number }>();
  private rules = {} as Record<VenueKey, MerkleTree>;
  private venueField = {} as Record<VenueKey, bigint>;
  /** The loan opened by each case, for the default in case 3. */
  private loanOf = new Map<string, number>();
  /** How many times each fingerprint has been published. */
  private version = { register: 0, units: 0 };
  private setup: TechStep[] = [];

  private constructor(
    readonly proofs: ProofSystem,
    private readonly chains: ChainSession[],
  ) {}

  static async start(opts: { rpcUrls: string[]; proofSystem: 'ultrahonk' | 'dev' }): Promise<Demo> {
    const proofs = await ProofSystem.create(opts.proofSystem);
    const verifier = opts.proofSystem === 'dev' ? 'mock' : 'honk';
    const demo = new Demo(proofs, await Promise.all(opts.rpcUrls.map((url) => ChainSession.deploy(url, verifier))));
    await demo.setUp();
    return demo;
  }

  stop() {
    return this.proofs.destroy();
  }

  private venue(key: VenueKey): ChainSession {
    return this.chains[VENUES[key].chain];
  }

  /** The issuer posts the same fingerprint to every chain. */
  private async publish(fn: 'publishRegister' | 'publishUnits', root: bigint): Promise<Hex> {
    this.version[fn === 'publishRegister' ? 'register' : 'units'] += 1;
    const txs = await Promise.all(this.chains.map((c) => c.must(ACCOUNT.issuer, fn, [fieldHex(root)])));
    return txs[0];
  }

  /** How a firm appears inside the proof: lenders by their account, holders by a private reference. */
  private async firmField(key: FirmKey): Promise<bigint> {
    if (!LENDERS.includes(key)) return textField(FIRM_NAME[key]);
    return BigInt(await this.chains[0].read<Hex>('lenderField', [testAccount(ACCOUNT[key as 'NORTHGATE']).address]));
  }

  private async setUp() {
    const hash = this.proofs.poseidon2;
    await Promise.all(this.chains.map((c) => c.setTime(BigInt(OPENING_AT))));
    this.register = await MerkleTree.create(hash, REGISTER_DEPTH);
    this.units = await MerkleTree.create(hash, UNITS_DEPTH);

    for (const [i, key] of (Object.keys(PASSES) as (keyof typeof PASSES)[]).entries()) {
      const pass: Pass = { salt: labelledSalt(`pass:${key}`), holder: await this.firmField(key), ...PASSES[key] };
      this.passes.set(key, { pass, index: i });
      await this.register.set(i, await passLeaf(hash, pass));
    }
    for (const [i, l] of LOTS.entries()) {
      const lot: Lot = {
        salt: labelledSalt(`lot:${l.ref}`),
        ref: l.ref,
        holder: this.passes.get(l.holder)!.pass.holder,
        token: toField(tokenId(TOKEN)),
        amount: l.amount,
        lockedFor: 0n,
      };
      this.lots.set(l.ref, { lot, index: i });
      await this.units.set(i, await lotLeaf(hash, lot));
    }
    await this.publish('publishRegister', this.register.root);
    await this.publish('publishUnits', this.units.root);

    for (const key of Object.keys(VENUES) as VenueKey[]) {
      const c = this.venue(key);
      this.venueField[key] = toField(await c.read<Hex>('venue'));
      const tree = await MerkleTree.create(hash, RULES_DEPTH);
      for (const [i, r] of VENUES[key].accepts.entries()) await tree.set(i, await ruleLeaf(hash, this.venueField[key], r));
      this.rules[key] = tree;
      await c.must(ACCOUNT.venue, 'publishRules', [fieldHex(tree.root)]);
      await c.must(ACCOUNT.venue, 'setTerms', [PRICE_CENTS, HAIRCUT_BPS]);
      for (const l of LENDERS) await c.must(ACCOUNT.venue, 'depositCash', [testAccount(ACCOUNT[l as 'NORTHGATE']).address, 20_000_000_00n]);
    }
    const policy = (key: VenueKey) => {
      const by = new Map<string, string[]>();
      for (const r of VENUES[key].accepts) by.set(KIND_LABEL[r.kind], [...(by.get(KIND_LABEL[r.kind]) ?? []), COUNTRY_LABEL[r.country]]);
      return [...by].map(([kind, where]) => row(`${key === 'HARBOUR' ? 'Harbour' : 'Quay'} takes`, `${kind}: ${where.join(', ')}`));
    };
    this.setup = [
      {
        title: 'Two files, kept by the issuer',
        say: 'Each line of a file is hashed, then pairs are hashed together until one number is left. That number is the fingerprint.',
        rows: [
          priv('Register', `${this.passes.size} live passes`),
          priv('One pass', 'holder, type, country, end date'),
          priv('Custody file', `${this.lots.size} lots of units`),
          priv('One lot', 'holder, amount, lock'),
          row('Hash', `Poseidon2, tree of ${2 ** REGISTER_DEPTH} lines`),
        ],
      },
      {
        title: 'Each venue’s policy, version 1',
        say: 'A policy is a list of investor types and countries. The contract holds only its fingerprint and version number.',
        rows: [
          ...policy('HARBOUR'),
          shown('Policy v1', short(fieldHex(this.rules.HARBOUR.root))),
          ...policy('QUAY'),
          shown('Policy v1', short(fieldHex(this.rules.QUAY.root))),
        ],
      },
      {
        title: 'Published on both chains',
        say: 'One contract per venue. The issuer posts the same two fingerprints to each. Only the issuer’s account is allowed to.',
        rows: [
          shown('Register v1', short(fieldHex(this.register.root))),
          shown('Custody v1', short(fieldHex(this.units.root))),
          ...this.chains.map((c, i) => row(`Chain ${c.d.chainId}`, `${i ? 'Quay' : 'Harbour'} at ${short(c.d.contract)}`)),
        ],
        code: codeAt('contract', 'revert NotIssuer()'),
      },
    ];
  }

  /** Changes one lot in the custody file and publishes the new fingerprint. */
  private async updateLot(ref: string, change: Partial<Lot>): Promise<Hex> {
    const entry = this.lots.get(ref)!;
    entry.lot = { ...entry.lot, ...change };
    await this.units.set(entry.index, await lotLeaf(this.proofs.poseidon2, entry.lot));
    return this.publish('publishUnits', this.units.root);
  }

  // ── The six cases ──────────────────────────────────────────────────────

  async runNext(): Promise<CaseResult> {
    const spec = CASES[this.cases.length];
    if (!spec) throw new RangeError('All cases have run');
    for (const c of this.chains) await c.setTime(BigInt(spec.at));
    const result = spec.id === 'c3' ? await this.runDefault(spec) : await this.runPledge(spec, PLEDGES[spec.id]);
    this.cases.push(result);
    return result;
  }

  async runAll(): Promise<CaseResult[]> {
    while (this.cases.length < CASES.length) await this.runNext();
    return this.cases;
  }

  private async runPledge(spec: CaseSpec, p: PledgeSpec): Promise<CaseResult> {
    const venue = VENUES[p.venue];
    const chain = this.venue(p.venue);
    const events: TimelineEvent[] = [];
    const say = (actor: string, title: string, detail: string, status: TimelineEvent['status'] = 'ok', tx?: Hex) =>
      events.push({ actor, title, detail, status, at: spec.at, tx });

    const borrowerIndex = ACCOUNT.pledge[spec.id as 'c1'];
    const lenderAddress = testAccount(ACCOUNT[p.lender as 'NORTHGATE']).address;
    const holder = this.passes.get(p.holder)!;
    const entry = this.lots.get(p.lot)!;
    const amount = entry.lot.amount;
    const nonce = keccak256(toBytes(`pledge:${spec.id}`));
    const pledgeId = await chain.read<Hex>('pledgeIdOf', [testAccount(borrowerIndex).address, lenderAddress, tokenId(TOKEN), amount, nonce]);
    say(
      firmShort(p.holder),
      `Offers ${tokens(amount)} at ${venue.name}`,
      `The offer comes from a one-use account. Its pledge id is ${short(pledgeId)}.`,
      'info',
    );

    // The custodian locks the lot for this pledge, unless it is already locked for another.
    const tech: TechStep[] = [];
    const oldUnits = this.units.root;
    const oldVersion = this.version.units;
    const wasFree = entry.lot.lockedFor === 0n;
    if (wasFree) {
      const tx = await this.updateLot(p.lot, { lockedFor: BigInt(pledgeId) });
      say(
        'Issuer',
        'Locks the units for this pledge',
        `The custody file changes, and a new fingerprint goes to both chains: ${short(fieldHex(this.units.root))}.`,
        'ok',
        tx,
      );
    } else {
      say('Issuer', 'Cannot lock the units again', `The custody file already has them locked for pledge ${short(fieldHex(entry.lot.lockedFor))}.`, 'fail');
    }

    tech.push({
      title: wasFree ? 'The units are locked' : 'The units can’t be locked again',
      say: wasFree
        ? 'The pledge id covers the venue, both parties, the token and the amount. Writing it into the custody file gives a new fingerprint.'
        : 'The custody file already names another pledge. The lock holds one id at a time.',
      rows: [
        shown('This pledge', short(pledgeId)),
        priv('Lot is locked for', short(fieldHex(entry.lot.lockedFor))),
        ...(wasFree
          ? [
              shown(`Custody v${oldVersion}`, short(fieldHex(oldUnits))),
              { ...shown(`Custody v${this.version.units}`, short(fieldHex(this.units.root))), tone: 'new' as const },
            ]
          : [shown(`Custody v${this.version.units}`, short(fieldHex(this.units.root)))]),
      ],
    });
    tech.push({
      title: 'Tied to exact versions',
      say: 'The contract looks up the latest version of each when the loan is opened. A proof made on an older one won’t verify.',
      rows: [
        shown(`Register v${this.version.register}`, short(fieldHex(this.register.root))),
        shown(`Custody v${this.version.units}`, short(fieldHex(this.units.root))),
        shown(`${venue.name.split(' ')[0]} policy v1`, short(fieldHex(this.rules[p.venue].root))),
        row('Policy takes', [...new Set(venue.accepts.map((r) => KIND_LABEL[r.kind]))].join(', ')),
        row('Proof is good for', '15 minutes'),
      ],
      code: codeAt('contract', 'revert ProofTooOld('),
    });

    // The wallet builds the statement. With no matching rule or pass it can only offer a stand-in, and the circuit refuses it.
    const { pass } = holder;
    const match = venue.accepts.findIndex((r) => r.kind === pass.kind && r.country === pass.country);
    const lenderField = BigInt(await chain.read<Hex>('lenderField', [lenderAddress]));
    const lenderEntry = this.passes.get(p.lender);
    const witness: Witness = {
      pass,
      passWitness: this.register.witness(holder.index),
      ruleIndex: Math.max(0, match),
      rulePath: this.rules[p.venue].witness(Math.max(0, match)).path,
      lot: entry.lot,
      lotWitness: this.units.witness(entry.index),
      lenderPass: lenderEntry?.pass ?? { ...pass, holder: lenderField },
      lenderWitness: this.register.witness(lenderEntry?.index ?? holder.index),
    };
    const pub: PublicInputs = {
      registerRoot: this.register.root,
      unitsRoot: this.units.root,
      rulesRoot: this.rules[p.venue].root,
      venue: this.venueField[p.venue],
      token: entry.lot.token,
      amount,
      lender: lenderField,
      pledgeId: BigInt(pledgeId),
      now: BigInt(spec.at),
    };

    const details = [
      `in date until ${day(pass.expiry)}`,
      `on ${venue.name.split(' ')[0]}’s own list`,
      `${tokens(amount)}, same holder`,
      'locked for this pledge only',
      `${firmShort(p.lender)} has a live pass`,
    ];
    const kept: KV[] = [
      { label: 'Holder', value: FIRM_NAME[p.holder] },
      { label: 'Type', value: KIND_LABEL[pass.kind] },
      { label: 'Country', value: COUNTRY_LABEL[pass.country] },
      { label: 'Pass ends', value: day(pass.expiry) },
      { label: 'Custody lot', value: p.lot },
    ];

    tech.push(
      inputsStep(
        this.proofs.privateInputs(witness, pub),
        [priv('Pass', 'holder, type, country, end date'), priv('Lot', 'reference, amount, lock'), priv('Paths', 'place in each file')],
        [
          ['register_root', fieldHex(pub.registerRoot)],
          ['units_root', fieldHex(pub.unitsRoot)],
          ['rules_root', fieldHex(pub.rulesRoot)],
          ['venue', fieldHex(pub.venue)],
          ['token', fieldHex(pub.token)],
          ['amount', pub.amount.toLocaleString('en-GB')],
          ['lender', fieldHex(pub.lender)],
          ['pledge_id', fieldHex(pub.pledgeId)],
          ['now', pub.now.toString()],
        ],
        9,
      ),
    );

    let generated;
    try {
      generated = await this.proofs.prove(witness, pub);
    } catch (err) {
      if (!(err instanceof UnprovableStatementError)) throw err;
      const why: Record<string, [number, string]> = {
        'holder pass out of date': [0, `ended ${day(pass.expiry)}`],
        'units pledged elsewhere': [3, 'locked for another pledge'],
        'lender may not receive token': [4, `${firmShort(p.lender)} has no pass`],
      };
      const [i, text] = why[err.reason] ?? [0, err.reason];
      details[i] = text;
      const failRows: Record<string, TechStep['rows']> = {
        'holder pass out of date': [priv('Pass ends', `${pass.expiry} (${day(pass.expiry)})`), shown('now', `${spec.at} (${day(BigInt(spec.at))})`)],
        'units pledged elsewhere': [priv('locked_for', short(fieldHex(entry.lot.lockedFor))), shown('pledge_id', short(pledgeId))],
        'lender may not receive token': [shown('lender', short(fieldHex(lenderField))), shown('register_root', short(fieldHex(this.register.root)))],
      };
      tech.push(
        failStep(
          err.reason,
          'This line has to be true, and it isn’t. The wallet finds out before it sends anything, so there is no transaction at all.',
          failRows[err.reason],
        ),
      );
      say(firmShort(p.holder), 'No proof can exist', `The circuit stops at “${err.reason}”. Nothing is sent to ${venue.name}, and no cash moves.`, 'fail');
      if (wasFree) {
        const tx = await this.updateLot(p.lot, { lockedFor: 0n });
        say('Issuer', 'Frees the units', 'The pledge did not go ahead, so the lock comes off and a new fingerprint is published.', 'info', tx);
      }
      return {
        id: spec.id,
        outcome: 'stopped',
        outcomeLabel: 'Nothing moved',
        reason: err.reason,
        checks: checkResults(details, err.reason),
        events,
        seen: [],
        kept,
        tech,
      };
    }
    const proof = proofMeta(generated);
    say(
      firmShort(p.holder),
      'Makes the pledge proof',
      `${proof.bytes.toLocaleString('en-GB')} bytes, in ${(proof.provingMs / 1000).toFixed(1)} seconds. All five checks in one.`,
    );

    const r = await chain.write(borrowerIndex, 'open', [lenderAddress, tokenId(TOKEN), amount, nonce, BigInt(spec.at), generated.proof]);
    if (!r.ok) throw new Error(`${venue.name} refused a pledge that should stand: ${r.error}`);
    const index = Number(await chain.read<bigint>('loanCount')) - 1;
    this.loanOf.set(spec.id, index);
    tech.push(proofStep(this.proofs, proof));
    tech.push(
      await txStep(
        chain,
        r.tx,
        'Checked on chain, then lent',
        'The contract rebuilds the nine public values and runs the verifier. If it says no, the whole transaction is undone.',
        'open(lender, token, amount, proof)',
        [row('Verifier', short(chain.d.verifier)), row('Event', 'LoanOpened', 'ok')],
        codeAt('contract', 'try verifier.verify('),
      ),
    );
    const loan = await chain.read<{ cash: bigint; dueAt: bigint; registerVersion: number; unitsVersion: number }>('loanAt', [BigInt(index)]);
    say(
      venue.name,
      `Checks the proof, then lends ${cash(loan.cash)}`,
      `The contract on chain ${chain.d.chainId} verified it against the three fingerprints. Due ${day(loan.dueAt)}.`,
      'ok',
      r.tx,
    );

    return {
      id: spec.id,
      outcome: 'pass',
      outcomeLabel: 'Loan opened',
      checks: checkResults(details),
      events,
      seen: [
        { label: 'Pledged by', value: `${short(testAccount(borrowerIndex).address)} (one-use)` },
        { label: 'Lender', value: FIRM_NAME[p.lender] },
        { label: 'Pledged', value: tokens(amount) },
        { label: 'Lent', value: cash(loan.cash) },
        { label: 'Fingerprints', value: `register v${loan.registerVersion}, units v${loan.unitsVersion}` },
        { label: 'Proof', value: 'verified' },
      ],
      kept,
      proof,
      tech,
    };
  }

  /** Case 3: the loan from case 1 goes unpaid, and the lender takes the units with no new check. */
  private async runDefault(spec: CaseSpec): Promise<CaseResult> {
    const p = PLEDGES.c1;
    const venue = VENUES[p.venue];
    const chain = this.venue(p.venue);
    const events: TimelineEvent[] = [];
    const index = this.loanOf.get('c1')!;
    const loan = await chain.read<{ dueAt: bigint; amount: bigint }>('loanAt', [BigInt(index)]);
    events.push({
      actor: venue.name,
      title: 'The loan was not repaid',
      detail: `It was due on ${day(loan.dueAt)}. The chain clock has moved past that.`,
      status: 'info',
      at: spec.at,
    });
    const r = await chain.write(ACCOUNT.NORTHGATE, 'takeDelivery', [BigInt(index)]);
    if (!r.ok) throw new Error(`Delivery refused: ${r.error}`);
    events.push({
      actor: firmShort(p.lender),
      title: `Takes delivery of ${tokens(loan.amount)}`,
      detail: 'No new check at the worst moment: the proof made at the pledge already showed this lender may receive the token.',
      status: 'ok',
      at: spec.at,
      tx: r.tx,
    });
    const tx = await this.updateLot(p.lot, { holder: this.passes.get(p.lender)!.pass.holder, lockedFor: 0n });
    events.push({
      actor: 'Issuer',
      title: 'Moves the units in the custody file',
      detail: `They now belong to ${firmShort(p.lender)}. A new fingerprint goes to both chains.`,
      status: 'ok',
      at: spec.at,
      tx,
    });
    return {
      id: spec.id,
      outcome: 'pass',
      outcomeLabel: 'Delivered to the lender',
      checks: checkResults(['shown at the pledge', 'shown at the pledge', 'shown at the pledge', 'shown at the pledge', 'shown at the pledge']),
      events,
      seen: [
        { label: 'Loan', value: `no. ${index + 1}, unpaid` },
        { label: 'Delivered to', value: FIRM_NAME[p.lender] },
        { label: 'Units', value: tokens(loan.amount) },
        { label: 'New proof needed', value: 'none' },
      ],
      kept: [
        { label: 'Who defaulted', value: FIRM_NAME[p.holder] },
        { label: 'Type', value: KIND_LABEL[PASSES.LARKFIELD.kind] },
        { label: 'Country', value: COUNTRY_LABEL[PASSES.LARKFIELD.country] },
        { label: 'Custody lot', value: p.lot },
      ],
      tech: [
        {
          title: 'The loan is past due',
          say: 'The contract has its own clock. Until the due date passes, a call to take the units is refused.',
          rows: [row('Loan', `no. ${index + 1}, open`), row('Due', day(loan.dueAt)), row('Chain time', day(BigInt(spec.at)), 'new')],
          code: codeAt('contract', 'revert NotDueYet('),
        },
        await txStep(
          chain,
          r.tx,
          'Units delivered, no new proof',
          'The lender’s right to hold the token was rule five of the proof made at the start, so there is nothing left to check.',
          `takeDelivery(${index})`,
          [row('Event', 'Delivered', 'ok'), { ...shown(`Custody v${this.version.units}`, short(fieldHex(this.units.root))), tone: 'new' }],
        ),
      ],
    };
  }

  // ── The auditor: replays every loan from the two chains alone ──────────

  async audit(): Promise<AuditResult[]> {
    const out: AuditResult[] = [];
    for (const key of Object.keys(VENUES) as VenueKey[]) {
      const c = this.venue(key);
      const opened = await c.events('LoanOpened');
      for (const e of opened) {
        const index = e.args.index as bigint;
        const loan = await c.read<{ proofHash: Hex; amount: bigint; status: number }>('loanAt', [index]);
        const proof = await c.argOfTx(e.transactionHash, 5);
        const inputs = await c.read<Hex[]>('inputsOf', [index]);
        const checks = [
          { label: 'Proof in the transaction is the one on record', ok: keccak256(proof) === loan.proofHash, detail: short(loan.proofHash) },
          { label: 'Proof verifies again', ok: await c.verify(proof, inputs), detail: `${inputs.length} inputs, rebuilt from the chain` },
        ];
        out.push({ title: `${VENUES[key].name}, chain ${c.d.chainId}: ${tokens(loan.amount)} pledged`, ok: checks.every((x) => x.ok), checks });
      }
    }
    return out;
  }

  async state(): Promise<DemoState> {
    return {
      proofSystem: this.proofs.kind,
      chains: this.chains.map((c) => ({ id: c.d.chainId, contract: c.d.contract, verifier: c.d.verifier })),
      chainTime: Number(await this.chains[0].time()),
      setup: this.setup,
      cases: this.cases,
      total: CASES.length,
    };
  }
}
