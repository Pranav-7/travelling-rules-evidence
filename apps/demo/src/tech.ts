import { readFileSync } from 'node:fs';
import type { Hex } from 'viem';
import { CIRCUIT, type ProofSystem } from '@tre/circuits';
import { CONTRACT } from '@tre/contracts';
import { short, type ChainSession } from './chain';
import type { TechCode, TechRow, TechStep } from './types';

/**
 * What the technical side of the panel shows. Every value comes from the run
 * itself: roots from the trees, gas and blocks from receipts, and code read
 * from the source files, with its real line number.
 */

const FILES = {
  circuit: { name: 'main.nr', url: new URL(`../../../packages/circuits/${CIRCUIT}/src/main.nr`, import.meta.url) },
  contract: { name: `${CONTRACT}.sol`, url: new URL(`../../../packages/contracts/src/${CONTRACT}.sol`, import.meta.url) },
};

/** The statement in a source file that contains `needle`, with its line number. */
export function codeAt(file: keyof typeof FILES, needle: string, tone?: 'ok' | 'fail'): TechCode {
  const lines = readFileSync(FILES[file].url, 'utf8').split('\n');
  const hit = lines.findIndex((l) => l.includes(needle) && !l.trim().startsWith('//'));
  if (hit < 0) throw new Error(`"${needle}" is not in ${FILES[file].name}`);
  let from = hit;
  // An assertion can run over several lines; start where it starts.
  if (file === 'circuit') while (from > 0 && !lines[from].includes('assert(')) from--;
  let to = hit;
  while (to < lines.length - 1 && !lines[to].trimEnd().endsWith(';')) to++;
  const block = lines.slice(from, to + 1);
  const indent = Math.min(...block.map((l) => l.length - l.trimStart().length));
  return { at: `${FILES[file].name}, line ${from + 1}`, text: block.map((l) => l.slice(indent)).join('\n'), tone };
}

export const priv = (label: string, value: string): TechRow => ({ label, value, side: 'private' });
export const pub = (label: string, value: string): TechRow => ({ label, value, side: 'public' });
export const row = (label: string, value: string, tone?: TechRow['tone']): TechRow => ({ label, value, tone });

/** Which values go into the proof, and who supplies them. */
export function inputsStep(privateCount: number, privateRows: TechRow[], names: [string, Hex | string][], count: number): TechStep {
  return {
    title: 'What goes into the proof',
    say: `${privateCount} private values stay on this side. ${count} public ones are supplied by the contract, so nobody can pick their own.`,
    rows: [...privateRows, ...names.map(([n, v]) => pub(n, v.startsWith('0x') ? short(v) : v))],
  };
}

export function proofStep(p: ProofSystem, g: { bytes: number; provingMs: number; hash: Hex }): TechStep {
  return {
    title: 'The proof is made',
    say: 'The rules run inside a circuit. If every one holds, it gives one short proof. The private values can’t be read back out of it.',
    rows: [
      row('Circuit', `${CIRCUIT} (Noir)`),
      row('Size', p.gates ? `${p.gates.toLocaleString('en-GB')} gates` : 'not measured'),
      row('Proof system', p.kind === 'ultrahonk' ? 'UltraHonk, zero knowledge' : 'development stand-in'),
      row('Made in', `${(g.provingMs / 1000).toFixed(2)} seconds`),
      row('Proof', `${g.bytes.toLocaleString('en-GB')} bytes`),
      row('Proof hash', short(g.hash)),
    ],
  };
}

/** No proof: the exact line that stopped it. */
export const failStep = (reason: string, say: string, rows: TechRow[] = []): TechStep => ({
  title: 'The circuit stops here',
  say,
  rows: [...rows, row('Result', 'no proof can be made', 'fail')],
  code: codeAt('circuit', `"${reason}"`, 'fail'),
});

/** A mined transaction: the call, the block and the gas, from its receipt. */
export async function txStep(chain: ChainSession, tx: Hex, title: string, say: string, call: string, rows: TechRow[] = [], code?: TechCode): Promise<TechStep> {
  const r = await chain.pc.getTransactionReceipt({ hash: tx });
  return {
    title,
    say,
    rows: [
      row('Call', call),
      ...rows,
      row('Block', `${r.blockNumber} on chain ${chain.d.chainId}`),
      row('Gas used', r.gasUsed.toLocaleString('en-GB')),
      row('Transaction', short(tx)),
    ],
    code,
  };
}
