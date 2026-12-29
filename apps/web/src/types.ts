/** Mirrors apps/demo/src/types.ts; kept local so the UI bundle needs nothing from the server. */
export type Outcome = 'pass' | 'stopped' | 'refused';
export interface KV {
  label: string;
  value: string;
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
  checks: { label: string; status: 'pass' | 'fail' | 'skip'; detail: string }[];
  events: { actor: string; title: string; detail: string; status: 'ok' | 'fail' | 'info'; at: number; tx?: string }[];
  seen: KV[];
  kept: KV[];
  proof?: { bytes: number; provingMs: number; hash: string };
  tech: TechStep[];
}
export interface AuditResult {
  title: string;
  ok: boolean;
  checks: { label: string; ok: boolean; detail: string }[];
}
export interface DemoState {
  proofSystem: 'ultrahonk' | 'dev';
  chains: { id: number; contract: string; verifier: string }[];
  chainTime: number;
  setup: TechStep[];
  cases: CaseResult[];
  total: number;
}

/**
 * One line of the walkthrough: one press of →. The line says which picture to
 * show and what goes in the side panel. Beats with a `case` run that case on
 * the local chain the first time they are reached, so everything on screen is a
 * real result, not a recording.
 */
export interface Beat {
  text: string;
  tone?: 'ok' | 'fail';
  /** Name of a picture in firm/scene.ts. */
  view: string;
  panel: 'parts' | 'case' | 'audit' | 'recap';
  /** Which part to highlight in the legend. */
  part?: number;
  /** Index into CASES. */
  case?: number;
  /** How many checks have been revealed. */
  checks?: number;
  /** Which technical step is open: of the case, or of the opening. */
  tech?: number;
  /** Show the outcome. */
  stamp?: boolean;
  /** Show what each side sees, looking as the shared side or the private side. */
  sees?: 'shared' | 'private';
}

export interface Copy {
  title: string;
  tagline: string;
  /** Under the title on the opening card. */
  lede: string;
  note: string;
  /** What a case is called here. */
  caseWord: string;
  /** Headings for the two groups of cases. */
  groups: { pass: string; stop: string };
  parts: { name: string; text: string; tone: 'private' | 'shared' | 'proof' }[];
  shared: { name: string; heading: string };
  private: { name: string; heading: string };
  recap: { changes: string[]; same: string[]; limits: string[] };
}
