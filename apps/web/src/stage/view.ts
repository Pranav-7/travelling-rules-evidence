import type { View } from './engine';

/** Lays one picture over another: later settings win, object by object. */
export function over(...vs: View[]): View {
  const out: View = { set: {}, labels: {}, flows: [] };
  for (const v of vs) {
    if (v.cam) out.cam = v.cam;
    for (const [k, p] of Object.entries(v.set ?? {})) out.set![k] = { ...out.set![k], ...p };
    for (const [k, p] of Object.entries(v.labels ?? {})) out.labels![k] = { show: true, ...out.labels![k], ...p };
    if (v.flows) out.flows = v.flows;
  }
  return out;
}
