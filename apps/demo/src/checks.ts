import { CHECKS } from '@tre/shared';
import type { CheckResult } from './types';

/**
 * Turns the circuit's answer into the list on screen. With no reason, every
 * rule held. With a reason, the rules before it held, that one failed, and the
 * circuit never reached the rest.
 */
export function checkResults(details: string[], failed?: string): CheckResult[] {
  const at = failed === undefined ? -1 : CHECKS.findIndex((c) => c.asserts.includes(failed));
  if (failed !== undefined && at < 0) throw new Error(`No check on screen covers "${failed}"`);
  return CHECKS.map((c, i) => ({
    label: c.label,
    status: at < 0 || i < at ? 'pass' : i === at ? 'fail' : 'skip',
    detail: at >= 0 && i > at ? 'not reached' : details[i],
  }));
}
