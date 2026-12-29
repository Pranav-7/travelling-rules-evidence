import { decodeFunctionData, keccak256, type Hex, type PublicClient } from 'viem';
import { CONTRACT, abi, deploySystem, publicClientFor, revertError, testAccount, walletFor, type Deployment } from '@tre/contracts';

export type WriteResult = { ok: true; tx: Hex } | { ok: false; error: string; args: readonly unknown[] };

/** One local chain with the demo's contract on it: writes, reads, the clock and proof replay. */
export class ChainSession {
  private constructor(
    readonly d: Deployment,
    readonly pc: PublicClient,
  ) {}

  static async deploy(rpcUrl: string, verifier: 'honk' | 'mock'): Promise<ChainSession> {
    const chainId = await publicClientFor(rpcUrl).getChainId();
    return new ChainSession(await deploySystem(rpcUrl, { verifier, chainId }), publicClientFor(rpcUrl, chainId));
  }

  /** Sends a transaction. A refusal by the contract comes back as its error name, not as an exception. */
  async write(account: number, functionName: string, args: unknown[]): Promise<WriteResult> {
    const wallet = walletFor(this.d.rpcUrl, testAccount(account), this.d.chainId);
    try {
      const { request } = await this.pc.simulateContract({
        address: this.d.contract,
        abi: abi(),
        functionName,
        args,
        account: wallet.account!,
        chain: wallet.chain,
      } as never);
      const tx = await wallet.writeContract(request as never);
      const receipt = await this.pc.waitForTransactionReceipt({ hash: tx });
      return receipt.status === 'success' ? { ok: true, tx } : { ok: false, error: 'reverted', args: [] };
    } catch (err) {
      const e = revertError(err);
      if (!e) throw err;
      return { ok: false, error: e.name, args: e.args };
    }
  }

  async must(account: number, fn: string, args: unknown[]): Promise<Hex> {
    const r = await this.write(account, fn, args);
    if (!r.ok) throw new Error(`${fn} failed: ${r.error}`);
    return r.tx;
  }

  read<T>(functionName: string, args: unknown[] = []): Promise<T> {
    return this.pc.readContract({ address: this.d.contract, abi: abi(), functionName, args } as never) as Promise<T>;
  }

  async time(): Promise<bigint> {
    return (await this.pc.getBlock()).timestamp;
  }

  /** Moves the chain clock forward to `t` (never back). */
  async setTime(t: bigint): Promise<void> {
    if (t <= (await this.time())) return;
    for (const [method, params] of [
      ['evm_setNextBlockTimestamp', [Number(t)]],
      ['evm_mine', []],
    ] as const) {
      await fetch(this.d.rpcUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      });
    }
  }

  async events(eventName: string): Promise<{ args: Record<string, unknown>; transactionHash: Hex }[]> {
    return (await this.pc.getContractEvents({ address: this.d.contract, abi: abi(), eventName, fromBlock: 0n } as never)) as never;
  }

  /** Pulls an argument (the proof) back out of a mined transaction, as an auditor would. */
  async argOfTx(tx: Hex, index: number): Promise<Hex> {
    const { input } = await this.pc.getTransaction({ hash: tx });
    return (decodeFunctionData({ abi: abi(), data: input }).args as unknown[])[index] as Hex;
  }

  /** Runs the on-chain verifier again. A verifier that reverts is a "no". */
  async verify(proof: Hex, inputs: Hex[]): Promise<boolean> {
    try {
      return (await this.pc.readContract({
        address: this.d.verifier,
        abi: abi(this.d.verifierKind === 'honk' ? 'HonkVerifier' : 'MockVerifier'),
        functionName: 'verify',
        args: [proof, inputs],
      })) as boolean;
    } catch {
      return false;
    }
  }
}

export const contractName = CONTRACT;
export const short = (h: string) => `${h.slice(0, 8)}…${h.slice(-4)}`;
export const proofMeta = (g: { proof: Hex; provingMs: number }) => ({
  bytes: (g.proof.length - 2) / 2,
  provingMs: g.provingMs,
  hash: keccak256(g.proof),
});
