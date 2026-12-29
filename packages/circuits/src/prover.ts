import { Barretenberg, UltraHonkBackend } from '@aztec/bb.js';
import { Noir, type CompiledCircuit } from '@noir-lang/noir_js';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { bytesToHex, encodeAbiParameters, hexToBytes, keccak256, type Hex } from 'viem';
import { bytesToField, fieldToBytes, type Poseidon2 } from '@tre/shared';
import { ASSERTIONS, CIRCUIT, inputMap, publicInputsOf, type PublicInputs, type Witness } from './statement';

export interface GeneratedProof {
  proof: Hex;
  publicInputs: Hex[];
  provingMs: number;
}

/** The statement is false for these inputs, so no proof can exist. `reason` is the failing assertion. */
export class UnprovableStatementError extends Error {
  constructor(readonly reason: string) {
    super(`Cannot construct proof: ${reason}`);
    this.name = 'UnprovableStatementError';
  }
}

/** The stand-in proof MockVerifier accepts: abi.encode(keccak256(abi.encode(publicInputs))). */
export function devProof(publicInputs: Hex[]): Hex {
  return encodeAbiParameters([{ type: 'bytes32' }], [keccak256(encodeAbiParameters([{ type: 'bytes32[]' }], [publicInputs]))]);
}

/**
 * Executes the circuit and produces proofs for its on-chain verifier.
 *
 * 'ultrahonk': real zero-knowledge proofs (UltraHonk over BN254).
 * 'dev': for machines without the public trusted setup, and for fast tests. The
 *        circuit still runs, so every rule is enforced exactly the same; only
 *        the succinct proof is replaced by a commitment that MockVerifier
 *        accepts. Selected explicitly with --dev-proofs; the UI says so.
 */
export class ProofSystem {
  /** Circuit size, for the technical panel. */
  gates = 0;
  private readonly noir: Noir;
  private readonly backend: UltraHonkBackend;

  private constructor(
    readonly kind: 'ultrahonk' | 'dev',
    private readonly bb: Barretenberg,
  ) {
    const circuit = JSON.parse(readFileSync(new URL(`../target/${CIRCUIT}.json`, import.meta.url), 'utf8')) as CompiledCircuit;
    this.noir = new Noir(circuit);
    this.backend = new UltraHonkBackend(circuit.bytecode, bb);
  }

  static async create(kind: 'ultrahonk' | 'dev'): Promise<ProofSystem> {
    const p = new ProofSystem(kind, await Barretenberg.new(kind === 'dev' ? { skipSrsInit: true } : {}));
    const { bytecode } = JSON.parse(readFileSync(new URL(`../target/${CIRCUIT}.json`, import.meta.url), 'utf8')) as CompiledCircuit;
    const info = await p.bb.circuitStats({
      circuit: { name: CIRCUIT, bytecode: gunzipSync(Buffer.from(bytecode, 'base64')), verificationKey: new Uint8Array() },
      includeGatesPerOpcode: false,
      settings: { ipaAccumulation: false, oracleHashType: 'keccak', disableZk: false, optimizedSolidityVerifier: false },
    });
    p.gates = info.numGates;
    return p;
  }

  readonly poseidon2: Poseidon2 = async (inputs) => {
    const { hash } = await this.bb.poseidon2Hash({ inputs: inputs.map(fieldToBytes) });
    return bytesToField(hash);
  };

  /** Runs every rule in the circuit. Throws UnprovableStatementError if any fails. */
  async check(w: Witness, pub: PublicInputs): Promise<Uint8Array> {
    try {
      const { witness } = await this.noir.execute(inputMap(w, pub));
      return witness;
    } catch (err) {
      const text = err instanceof Error ? err.message : String(err);
      throw new UnprovableStatementError(ASSERTIONS.find((a) => text.includes(a)) ?? text.split('\n')[0]);
    }
  }

  async prove(w: Witness, pub: PublicInputs): Promise<GeneratedProof> {
    const witness = await this.check(w, pub);
    const started = performance.now();
    if (this.kind === 'dev') {
      const publicInputs = publicInputsOf(pub);
      return { proof: devProof(publicInputs), publicInputs, provingMs: Math.round(performance.now() - started) };
    }
    const { proof, publicInputs } = await this.backend.generateProof(witness, { verifierTarget: 'evm' });
    return { proof: bytesToHex(proof), publicInputs: publicInputs as Hex[], provingMs: Math.round(performance.now() - started) };
  }

  /** Off-chain verification, for the tests. The demo verifies on chain. */
  async verify(p: { proof: Hex; publicInputs: Hex[] }): Promise<boolean> {
    if (this.kind === 'dev') return p.proof === devProof(p.publicInputs);
    return this.backend.verifyProof({ proof: hexToBytes(p.proof), publicInputs: p.publicInputs }, { verifierTarget: 'evm' });
  }

  /** How many private values a witness holds: everything in the circuit's inputs that is not public. */
  privateInputs(w: Witness, pub: PublicInputs): number {
    const count = (v: unknown): number =>
      Array.isArray(v) ? v.reduce<number>((n, x) => n + count(x), 0) : v && typeof v === 'object' ? count(Object.values(v)) : 1;
    return count(inputMap(w, pub)) - publicInputsOf(pub).length;
  }

  destroy() {
    return this.bb.destroy();
  }
}
