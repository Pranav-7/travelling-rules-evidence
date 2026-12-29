import type { Stage, V3, View } from '../stage/engine';
import { bank, cabinet, coins, fingerprint, floorPlate, gate, island, padlock, pane, passCard, pawn, seal, tablet, tokenLot, vault } from '../stage/kit';
import { over } from '../stage/view';

/**
 * Left of the glass: the issuer, with the register, the custody vault and the
 * units. Right of it: two venues, one per chain. Only fingerprints and proofs
 * cross. TOP is the height of an island's surface.
 */
const TOP = 0.36;
const HARBOUR_Z = -5.2;
const QUAY_Z = 5.2;
const GATE_X = 4.3;

export function buildScene(s: Stage) {
  s.add('issuer', island(8.6, 9.4), { at: [-8.3, 0, 0] });
  s.add('register', cabinet(9), { at: [-10.5, TOP, -2.5], size: 1.15 });
  s.add('vault', vault(), { at: [-6.6, TOP, -2.7], size: 1.1 });
  s.add('fund', pawn('rust', 1.7), { at: [-10.6, TOP, 2.2] });
  s.add('otherFund', pawn('steel', 1.7), { at: [-9.1, TOP, 3.4], show: false });
  s.add('pass', passCard(), { at: [-10.5, 2.9, -1.2], size: 1.25, show: false });
  s.add('lot1', tokenLot(4), { at: [-7.5, TOP, 0.9], size: 1.1 });
  s.add('lot2', tokenLot(3), { at: [-5.8, TOP, 0.9], size: 1.1 });
  s.add('lot3', tokenLot(2, 'steel'), { at: [-7.5, TOP, 2.9], size: 1.1, show: false });
  s.add('lock1', padlock(), { at: [-7.5, 1.72, 0.9], size: 1.15, show: false });
  s.add('lock2', padlock(), { at: [-5.8, 1.4, 0.9], size: 1.15, show: false });
  s.add('glass', pane(14), { at: [-3.1, 0, 0] });

  for (const [k, z] of [
    ['harbour', HARBOUR_Z],
    ['quay', QUAY_Z],
  ] as const) {
    s.add(k, island(8.2, 6.2), { at: [7.5, 0, z] });
    s.add(`${k}.gate`, gate(2.5, 2.2), { at: [GATE_X, TOP, z], turn: Math.PI / 2 });
    s.add(`${k}.rules`, tablet(3, 1.35, 1.6), { at: [6.2, TOP, z - 2.1], turn: -0.15 });
    s.add(`${k}.lender`, bank(), { at: [9.5, TOP, z - 1.1], size: 0.95 });
    s.add(`${k}.cash`, coins(6), { at: [8.2, TOP, z + 1.6], size: 1.05 });
    s.add(`${k}.account`, floorPlate('ONE-USE ACCOUNT', 3.1, 2, 0.8), { at: [1.4, 0, z + 2.6], show: false });
  }
  s.add('stranger', pawn('steel', 1.6), { at: [10.6, TOP, HARBOUR_Z + 1.7], show: false });
  s.add('auditor', pawn('navy', 1.8), { at: [1.3, 0, 0.3], show: false });

  // Fingerprints stand just past the glass; each starts at the thing it is taken from.
  s.add('fp.register', fingerprint(), { at: [-1.5, 0.62, -2.6], turn: -0.2, show: false });
  s.add('fp.units', fingerprint(), { at: [-1.2, 0.62, -0.3], turn: -0.2, show: false });
  s.add('fp.harbour', fingerprint(), { at: [2.3, 0.62, HARBOUR_Z - 2.2], turn: -0.2, show: false });
  s.add('fp.quay', fingerprint(), { at: [2.3, 0.62, QUAY_Z - 2.2], turn: -0.2, show: false });
  s.add('seal1', seal(), { at: [-9.6, 3.4, 1.6], show: false });
  s.add('seal2', seal(), { at: [-9.6, 3.4, 1.6], show: false });

  s.label('l.issuer', { kind: 'place', at: [-8.3, 0, 5.2], text: 'The issuer', sub: 'register and custody file' });
  s.label('l.harbour', { kind: 'place', at: [10.2, 0, HARBOUR_Z + 3.35], text: 'Harbour Markets', sub: 'first chain' });
  s.label('l.quay', { kind: 'place', at: [8.4, 0, QUAY_Z + 3.4], text: 'Quay Finance', sub: 'second chain' });
  s.label('l.glass', { kind: 'place', at: [-3.1, 0, 7.4], text: 'The glass', sub: 'nothing private crosses', show: false });

  const flag = (id: string, on: string, at: V3) => s.label(id, { kind: 'flag', on, at });
  flag('f.register', 'register', [0, 2.0, 0]);
  flag('f.vault', 'vault', [0, 2.5, 0]);
  flag('f.fund', 'fund', [0, 2.05, 0]);
  flag('f.otherFund', 'otherFund', [0, 2.05, 0]);
  flag('f.pass', 'pass', [0, 0.75, 0]);
  flag('f.lot1', 'lot1', [0, 2.5, 0]);
  flag('f.lot2', 'lot2', [0, 2.2, 0]);
  flag('f.seal1', 'seal1', [0, 1.3, 0]);
  flag('f.seal2', 'seal2', [0, 1.3, 0]);
  flag('f.fp', 'fp.units', [0, 0.8, 0]);
  flag('f.fpReg', 'fp.register', [0, 0.8, 0]);
  flag('f.fpHar', 'fp.harbour', [0, 0.8, 0]);
  flag('f.hcash', 'harbour.cash', [0, 1.35, 0]);
  flag('f.qcash', 'quay.cash', [0, 1.35, 0]);
  flag('f.hrules', 'harbour.rules', [0, 2.0, 0]);
  flag('f.qrules', 'quay.rules', [0, 2.0, 0]);
  flag('f.hlender', 'harbour.lender', [0, 2.7, 0]);
  flag('f.qlender', 'quay.lender', [0, 2.7, 0]);
  flag('f.stranger', 'stranger', [0, 1.95, 0]);
  flag('f.auditor', 'auditor', [0, 2.15, 0]);

  s.flow('toHarbour', [
    [-9.6, 0.5, 1.8],
    [-3.1, 0.5, 0.4],
    [2.2, 0.3, HARBOUR_Z],
    [GATE_X, 0.5, HARBOUR_Z],
  ]);
  s.flow('toQuay', [
    [-9.6, 0.5, 1.8],
    [-3.1, 0.5, 2.2],
    [2.2, 0.3, QUAY_Z],
    [GATE_X, 0.5, QUAY_Z],
  ]);
  s.flow('takeUnits', [
    [-6.6, 0.6, 0.6],
    [-1, 0.4, -1.6],
    [GATE_X, 0.5, HARBOUR_Z],
    [9.2, 0.6, HARBOUR_Z + 0.6],
  ]);
}

// ── Pictures ─────────────────────────────────────────────────────────────

const prints: View = { set: { 'fp.register': { show: true }, 'fp.units': { show: true }, 'fp.harbour': { show: true }, 'fp.quay': { show: true } } };
const onGate = (z: number): V3 => [GATE_X - 0.1, 3.9, z];

const loan1: View = {
  set: {
    lock1: { show: true },
    seal1: { show: true, at: onGate(HARBOUR_Z), size: 0.8 },
    'harbour.gate': { tone: 'ok' },
    'harbour.account': { show: true },
    'harbour.cash': { at: [1.4, 0.14, HARBOUR_Z + 2.35] },
  },
};
const loan2: View = {
  set: {
    lock2: { show: true },
    seal2: { show: true, at: onGate(QUAY_Z), size: 0.8 },
    'quay.gate': { tone: 'ok' },
    'quay.account': { show: true },
    'quay.cash': { at: [1.4, 0.14, QUAY_Z + 2.35] },
  },
};
/** After the default: the first lot belongs to the lender. */
const taken: View = { set: { lot1: { at: [7.4, TOP, HARBOUR_Z + 1.1] }, lock1: { show: false } } };
const later = over(prints, loan1, loan2, taken, {
  set: { 'harbour.cash': { show: false }, 'harbour.account': { show: false }, 'quay.cash': { show: false }, 'quay.account': { show: false } },
});
const wide = { x: -0.3, z: 0.2, span: 30.5 };

export const views: Record<string, View> = {
  home: { cam: { x: -0.4, z: 0.3, span: 29.5 } },
  issuer: {
    cam: { x: -7.6, z: 0.4, span: 17.5, turn: 0.12 },
    set: { harbour: { tone: 'dim' }, quay: { tone: 'dim' } },
    labels: { 'f.register': { text: 'Who may hold it' }, 'f.vault': { text: 'Custody' }, 'f.fund': { text: 'A holder', tone: 'warn' } },
  },
  venues: {
    cam: { x: 6.6, z: 0.3, span: 22, turn: -0.08 },
    labels: { 'f.hrules': { text: 'Its rules' }, 'f.qrules': { text: 'Its rules' }, 'f.hlender': { text: 'Lender' } },
  },
  prints: over(
    {
      cam: { x: -1.2, z: 0.2, span: 25 },
      labels: { 'l.glass': {}, 'f.fp': { text: 'Fingerprints', wait: 1 } },
    },
    {
      set: {
        'fp.register': { show: true, wait: 0.1, arc: 1.4 },
        'fp.units': { show: true, wait: 0.3, arc: 1.4 },
        'fp.harbour': { show: true, wait: 0.5, arc: 1 },
        'fp.quay': { show: true, wait: 0.6, arc: 1 },
      },
    },
  ),

  'c1.offer': over(prints, {
    cam: { x: -6.2, z: 0.4, span: 19, turn: 0.1 },
    set: { lock1: { show: true, wait: 0.5 }, fund: { at: [-10.2, TOP, 2.6] } },
    labels: { 'f.fund': { text: 'Larkfield, the fund', tone: 'warn' }, 'f.lot1': { text: '5,000,000 tokens, locked', wait: 0.9 } },
  }),
  'c1.policy': over(prints, {
    cam: { x: 0.8, z: -1.6, span: 23 },
    set: { lock1: { show: true }, fund: { at: [-10.2, TOP, 2.6] }, 'fp.quay': { show: false }, 'harbour.rules': { tone: 'on' } },
    labels: {
      'f.fpReg': { text: 'Register v1', wait: 0.4 },
      'f.fp': { text: 'Custody v2', tone: 'ok', wait: 0.8 },
      'f.fpHar': { text: 'Harbour policy v1', wait: 1.2 },
    },
  }),
  'c1.inputs': over(prints, {
    cam: { x: -6.2, z: 0.4, span: 19, turn: 0.1 },
    set: { lock1: { show: true }, fund: { at: [-9.4, TOP, 1.6] }, pass: { show: true, tone: 'warn' }, lot1: { tone: 'on' } },
    labels: {
      'f.pass': { text: 'Private', tone: 'warn', wait: 0.5 },
      'f.lot1': { text: 'Private', tone: 'warn', wait: 0.8 },
      'f.fp': { text: 'Public', wait: 1.2 },
    },
  }),
  'c1.proof': over(prints, {
    cam: wide,
    set: {
      lock1: { show: true },
      fund: { at: [-9.4, TOP, 1.6] },
      seal1: { show: true, at: [0.9, 2.5, HARBOUR_Z + 0.4], arc: 2, time: 1.4 },
      'harbour.gate': { tone: 'on' },
    },
    labels: { 'f.seal1': { text: 'Pledge proof', tone: 'ok', wait: 1.1 } },
    flows: ['toHarbour'],
  }),
  'c1.lent': over(prints, loan1, {
    cam: { x: 3.4, z: -1.6, span: 21 },
    set: { 'harbour.cash': { arc: 1.8, wait: 0.7, time: 1.2 }, fund: { at: [-9.4, TOP, 1.6] } },
    labels: { 'f.seal1': { text: 'Checked', tone: 'ok' }, 'f.hcash': { text: '$4,750,000', tone: 'warn', wait: 1.6 } },
  }),
  'c1.sees': over(prints, loan1, {
    cam: { x: -1.4, z: 0, span: 26 },
    set: {
      issuer: { tone: 'dim' },
      register: { tone: 'dim' },
      vault: { tone: 'dim' },
      fund: { tone: 'dim' },
      lot1: { tone: 'dim' },
      lot2: { tone: 'dim' },
      lock1: { tone: 'dim' },
    },
    labels: { 'l.glass': {}, 'f.hcash': { text: '$4,750,000', tone: 'warn' }, 'f.seal1': { text: 'Pledge allowed', tone: 'ok' } },
  }),

  'c2.proof': over(prints, loan1, {
    cam: wide,
    set: {
      lock2: { show: true, wait: 0.2 },
      fund: { at: [-9.4, TOP, 1.6] },
      seal2: { show: true, at: [0.9, 2.5, QUAY_Z + 0.2], arc: 2, time: 1.4, wait: 0.5 },
      'quay.gate': { tone: 'on' },
    },
    labels: { 'f.lot2': { text: '3,000,000 tokens' }, 'f.seal2': { text: 'New proof', tone: 'ok', wait: 1.6 } },
    flows: ['toQuay'],
  }),
  'c2.lent': over(prints, loan1, loan2, {
    cam: { x: 3.4, z: 1.4, span: 22 },
    set: { 'quay.cash': { arc: 1.8, wait: 0.6, time: 1.2 } },
    labels: { 'f.seal2': { text: 'Checked', tone: 'ok' }, 'f.qcash': { text: '$2,850,000', tone: 'warn', wait: 1.5 } },
  }),

  'c3.due': over(prints, loan1, loan2, {
    cam: { x: 1.4, z: -1.4, span: 24 },
    set: { 'harbour.cash': { tone: 'bad' }, 'harbour.lender': { tone: 'on' } },
    labels: { 'f.hcash': { text: 'Due 8 April, unpaid', tone: 'bad' }, 'f.hlender': { text: 'Northgate, the lender' } },
  }),
  'c3.taken': over(prints, loan1, loan2, taken, {
    cam: { x: 1.4, z: -1.4, span: 24 },
    set: { lot1: { arc: 3.2, time: 1.7 }, 'harbour.lender': { tone: 'ok' } },
    labels: { 'f.lot1': { text: '5,000,000 tokens, delivered', tone: 'ok', wait: 1.6 } },
    flows: ['takeUnits'],
  }),

  c4: over(later, {
    cam: { x: -5.6, z: 0.3, span: 20, turn: 0.1 },
    set: { pass: { show: true, tone: 'bad' }, otherFund: { show: true, tone: 'bad' }, lot3: { show: true } },
    labels: { 'f.pass': { text: 'Ended 31 March', tone: 'bad' }, 'f.otherFund': { text: 'Thorne, another fund', tone: 'warn' } },
  }),
  'c4.stop': over(later, {
    cam: { x: -3.4, z: -0.6, span: 24, turn: 0.06 },
    set: { pass: { show: true, tone: 'bad' }, otherFund: { show: true, tone: 'bad' }, lot3: { show: true } },
    labels: { 'f.pass': { text: 'Stops here', tone: 'bad' }, 'l.glass': {} },
  }),
  c5: over(later, {
    cam: { x: -5.6, z: 0.3, span: 20, turn: 0.1 },
    set: { lock2: { tone: 'warn' }, fund: { at: [-9.4, TOP, 1.6] } },
    labels: { 'f.lot2': { text: 'Pledged on the second chain', tone: 'warn' }, 'f.fund': { text: 'Larkfield, again', tone: 'warn' } },
  }),
  'c5.stop': over(later, {
    cam: { x: -0.6, z: 0.4, span: 28 },
    set: { lock2: { tone: 'bad' }, lot2: { tone: 'bad' }, fund: { at: [-9.4, TOP, 1.6] }, stranger: { show: true } },
    labels: { 'f.lot2': { text: 'Already locked for Quay', tone: 'bad' }, 'f.stranger': { text: 'A second lender' } },
  }),
  c6: over(later, {
    cam: { x: 4.6, z: -1.6, span: 21 },
    set: { stranger: { show: true, tone: 'bad' }, register: { tone: 'on' } },
    labels: { 'f.stranger': { text: 'No pass, so no exit', tone: 'bad' } },
  }),

  audit: over(later, {
    cam: { x: 2.4, z: 0.2, span: 23 },
    set: {
      auditor: { show: true },
      issuer: { tone: 'dim' },
      register: { tone: 'dim' },
      vault: { tone: 'dim' },
      fund: { tone: 'dim' },
      lot2: { tone: 'dim' },
      lock2: { tone: 'dim' },
    },
    labels: { 'f.auditor': { text: 'Auditor' }, 'f.seal1': { text: 'Holds', tone: 'ok', wait: 0.5 }, 'f.seal2': { text: 'Holds', tone: 'ok', wait: 0.9 } },
  }),
  recap: over(later, { cam: { x: -0.3, z: 0.2, span: 31 }, labels: { 'l.glass': {} } }),
};
