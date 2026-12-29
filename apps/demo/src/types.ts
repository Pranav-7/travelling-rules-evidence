import type { Hex } from 'viem';

/** What the demo service sends to the UI. apps/web/src/types.ts mirrors this file. */

export type Outcome = 'pass' | 'stopped' | 'refused';

export interface KV {
  label: string;
  value: string;
}

export interface TimelineEvent {
  actor: string;
  title: string;
  detail: string;
  status: 'ok' | 'fail' | 'info';
  at: number;
  tx?: Hex;
}

export interface CheckResult {
  label: string;
  /** 'skip': the circuit stopped at an earlier rule, so this one was not reached. */
  status: 'pass' | 'fail' | 'skip';
  detail: string;
}

/** One line in the technical panel. `side` marks a value as private or public. */
export interface TechRow {
  label: string;
  value: string;
  side?: 'private' | 'public';
  tone?: 'ok' | 'fail' | 'new';
}
export interface TechCode {
  /** File and line number. */
  at: string;
  text: string;
  tone?: 'ok' | 'fail';
}
/** One technical step: what is happening, in plain words, then the real values. */
export interface TechStep {
  title: string;
  say: string;
  rows: TechRow[];
  code?: TechCode;
}

export interface CaseResult {
  id: string;
  outcome: Outcome;
  outcomeLabel: string;
  reason?: string;
  checks: CheckResult[];
  events: TimelineEvent[];
  /** What the shared side received. */
  seen: KV[];
  /** What never left the private side. */
  kept: KV[];
  proof?: { bytes: number; provingMs: number; hash: Hex };
  /** What happened technically, step by step. */
  tech: TechStep[];
}

export interface AuditCheck {
  label: string;
  ok: boolean;
  detail: string;
}

export interface AuditResult {
  title: string;
  ok: boolean;
  checks: AuditCheck[];
}

export interface DemoState {
  proofSystem: 'ultrahonk' | 'dev';
  chains: { id: number; contract: Hex; verifier: Hex }[];
  chainTime: number;
  /** The technical side of the opening: what is published before any case runs. */
  setup: TechStep[];
  cases: CaseResult[];
  total: number;
}
