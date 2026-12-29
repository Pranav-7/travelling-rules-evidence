import type { ChildProcess } from 'node:child_process';
import type { Hex } from 'viem';
import { devProof } from '@tre/circuits';
import { abi, deploySystem, publicClientFor, revertError, startLocalChain, testAccount, walletFor, type Deployment } from '../lib/index';

/**
 * Contract tests use MockVerifier: its proof is a commitment to the public
 * inputs, so the wiring of every input is still checked. The end-to-end test
 * covers the real verifier.
 */
export class Harness {
  chain!: ChildProcess;
  d!: Deployment;

  async start(port: number) {
    const c = await startLocalChain(port);
    this.chain = c.process;
    this.d = await deploySystem(c.url, { verifier: 'mock' });
  }
  /** 'ok', or the name of the error the contract raised. */
  async call(account: number, functionName: string, args: unknown[]): Promise<string> {
    const pc = publicClientFor(this.d.rpcUrl);
    const w = walletFor(this.d.rpcUrl, testAccount(account));
    try {
      const { request } = await pc.simulateContract({ address: this.d.contract, abi: abi(), functionName, args, account: w.account!, chain: w.chain } as never);
      await pc.waitForTransactionReceipt({ hash: await w.writeContract(request as never) });
      return 'ok';
    } catch (err) {
      return revertError(err)?.name ?? String(err);
    }
  }
  read<T>(functionName: string, args: unknown[] = []): Promise<T> {
    return publicClientFor(this.d.rpcUrl).readContract({ address: this.d.contract, abi: abi(), functionName, args } as never) as Promise<T>;
  }
  async now(): Promise<bigint> {
    return (await publicClientFor(this.d.rpcUrl).getBlock()).timestamp;
  }
  async wait(seconds: number) {
    for (const [method, params] of [
      ['evm_increaseTime', [seconds]],
      ['evm_mine', []],
    ] as const) {
      await fetch(this.d.rpcUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      });
    }
  }
  proof = (inputs: Hex[]) => devProof(inputs);
  address = (i: number) => testAccount(i).address;
}
