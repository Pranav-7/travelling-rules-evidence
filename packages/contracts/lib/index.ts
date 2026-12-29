import { readFileSync } from 'node:fs';
import { spawn, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BaseError,
  createPublicClient,
  createWalletClient,
  decodeErrorResult,
  defineChain,
  http,
  type Abi,
  type Account,
  type Address,
  type Chain,
  type Hex,
  type PublicClient,
  type WalletClient,
} from 'viem';
import { mnemonicToAccount } from 'viem/accounts';
import { constructorArgs } from './roles';

export * from './roles';

const pkgRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Mnemonic of the local chain's pre-funded test accounts (Hardhat default). Never use outside a local chain. */
export const TEST_MNEMONIC = 'test test test test test test test test test test test junk';

/** The one contract of this demo. */
export const CONTRACT = 'VenueDesk';

interface Artifact {
  contractName: string;
  abi: Abi;
  bytecode: Hex;
  linkReferences: { library: string; sourceName: string; offsets: number[] }[];
}

export interface Deployment {
  chainId: number;
  rpcUrl: string;
  verifierKind: 'honk' | 'mock';
  contract: Address;
  verifier: Address;
}

const cache = new Map<string, Artifact>();
export function artifact(name: string): Artifact {
  let a = cache.get(name);
  if (!a) {
    a = JSON.parse(readFileSync(join(pkgRoot, 'artifacts', `${name}.json`), 'utf8')) as Artifact;
    cache.set(name, a);
  }
  return a;
}
export const abi = (name: string = CONTRACT): Abi => artifact(name).abi;

/** Replaces solc library placeholders with deployed library addresses. */
function linkBytecode(a: Artifact, libraries: Record<string, Address>): Hex {
  let code = a.bytecode.slice(2);
  for (const ref of a.linkReferences) {
    const address = libraries[ref.library];
    if (!address) throw new Error(`${a.contractName} needs library ${ref.library}`);
    for (const offset of ref.offsets) {
      const at = offset * 2;
      code = code.slice(0, at) + address.slice(2).toLowerCase() + code.slice(at + 40);
    }
  }
  return `0x${code}`;
}

/** A pre-funded account of the local chain. */
export function testAccount(index: number): Account {
  return mnemonicToAccount(TEST_MNEMONIC, { addressIndex: index });
}

export function localChain(rpcUrl: string, id: number): Chain {
  return defineChain({ id, name: `Local ${id}`, nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: [rpcUrl] } } });
}

export function publicClientFor(rpcUrl: string, chainId = 31337): PublicClient {
  return createPublicClient({ chain: localChain(rpcUrl, chainId), transport: http(rpcUrl, { retryCount: 0 }), pollingInterval: 25, cacheTime: 0 });
}

export function walletFor(rpcUrl: string, account: Account, chainId = 31337): WalletClient {
  return createWalletClient({ chain: localChain(rpcUrl, chainId), transport: http(rpcUrl, { retryCount: 0 }), account });
}

/**
 * Deploys the verifier and the demo's contract. `verifier: 'honk'` uses the
 * verifier generated from the circuit; `'mock'` accepts the dev proofs of
 * --dev-proofs and fast tests.
 */
export async function deploySystem(rpcUrl: string, opts: { verifier: 'honk' | 'mock'; chainId?: number }): Promise<Deployment> {
  const chainId = opts.chainId ?? 31337;
  const pc = publicClientFor(rpcUrl, chainId);
  const wallet = walletFor(rpcUrl, testAccount(0), chainId);
  const deploy = async (name: string, args: unknown[] = [], libraries: Record<string, Address> = {}): Promise<Address> => {
    const a = artifact(name);
    const hash = await wallet.deployContract({ abi: a.abi, bytecode: linkBytecode(a, libraries), args, account: wallet.account!, chain: wallet.chain });
    const receipt = await pc.waitForTransactionReceipt({ hash });
    if (receipt.status !== 'success' || !receipt.contractAddress) throw new Error(`Deployment of ${name} failed`);
    return receipt.contractAddress;
  };

  let verifier: Address;
  if (opts.verifier === 'honk') {
    const libs: Record<string, Address> = {};
    for (const ref of artifact('HonkVerifier').linkReferences) libs[ref.library] ??= await deploy(ref.library);
    verifier = await deploy('HonkVerifier', [], libs);
  } else {
    verifier = await deploy('MockVerifier');
  }
  const contract = await deploy(
    CONTRACT,
    constructorArgs(verifier, (i) => testAccount(i).address),
  );
  return { chainId, rpcUrl, verifierKind: opts.verifier, contract, verifier };
}

/** Starts a local Hardhat JSON-RPC node and resolves once it answers requests. */
export async function startLocalChain(port: number, chainId = 31337): Promise<{ url: string; chainId: number; process: ChildProcess }> {
  const require = createRequire(import.meta.url);
  const hardhatBin = join(dirname(require.resolve('hardhat/package.json')), 'internal', 'cli', 'bootstrap.js');
  const child = spawn(
    process.execPath,
    [hardhatBin, '--config', join(pkgRoot, 'hardhat.config.cjs'), 'node', '--hostname', '127.0.0.1', '--port', String(port)],
    { cwd: pkgRoot, env: { ...process.env, HARDHAT_DISABLE_TELEMETRY_PROMPT: 'true', CHAIN_ID: String(chainId) }, stdio: 'ignore' },
  );
  const url = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Local chain exited early (code ${child.exitCode}). Is port ${port} already in use?`);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] }),
      });
      if (res.ok) return { url, chainId, process: child };
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  child.kill();
  throw new Error('Local chain did not start within 60s');
}

/** The custom error (name and decoded arguments) carried by a failed call, however the node packaged it. */
export function revertError(err: unknown): { name: string; args: readonly unknown[] } | undefined {
  const isHex = (v: unknown): v is Hex => typeof v === 'string' && /^0x[0-9a-fA-F]{8,}$/.test(v);
  let raw: Hex | undefined;
  let decoded: { name: string; args: readonly unknown[] } | undefined;
  const visit = (e: unknown) => {
    if (!e || typeof e !== 'object' || raw) return;
    const d = (e as { data?: unknown }).data;
    if (isHex(d)) raw = d;
    else if (d && typeof d === 'object') {
      const inner = d as { data?: unknown; errorName?: string; args?: readonly unknown[] };
      if (isHex(inner.data)) raw = inner.data;
      else if (typeof inner.errorName === 'string') decoded = { name: inner.errorName, args: inner.args ?? [] };
    }
  };
  if (err instanceof BaseError) err.walk((e) => (visit(e), false));
  else visit(err);
  if (raw) {
    try {
      const r = decodeErrorResult({ abi: abi(), data: raw });
      return { name: r.errorName, args: r.args ?? [] };
    } catch {
      return decoded;
    }
  }
  return decoded;
}
