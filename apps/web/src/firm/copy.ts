import type { Copy } from '../types';

export const copy: Copy = {
  title: 'Rules that travel',
  tagline: 'A pledge that proves it’s allowed',
  lede: 'A fund wants to borrow against tokenised units on someone else’s venue. The proof travels with the pledge. The register stays home.',
  note: 'An independent prototype. Funds, venues and figures are fictional, and the register and prices are simulated.',
  caseWord: 'Case',
  groups: { pass: 'Three pledges stand', stop: 'Three are stopped' },
  parts: [
    { name: 'The issuer', text: 'Keeps the register of who may hold the token, and the custody file of whose units are whose.', tone: 'private' },
    { name: 'Two lending venues', text: 'Harbour Markets and Quay Finance, on two different chains. Each has its own rules.', tone: 'shared' },
    {
      name: 'Three fingerprints',
      text: 'Of the register, the custody file and each venue’s rules. They pin the data down without showing it.',
      tone: 'shared',
    },
    { name: 'One pledge proof', text: 'Checked by the venue’s contract before the loan opens.', tone: 'proof' },
  ],
  shared: { name: 'As the venue', heading: 'What the venue gets' },
  private: { name: 'As the issuer', heading: 'What stays with the issuer' },
  recap: {
    changes: ['The issuer publishes two fingerprints', 'Each venue publishes one of its rules', 'Each pledge carries one proof'],
    same: [
      'Who runs the register, and who may hold the token',
      'The venue’s price, haircut and decision to lend',
      'The lender’s own checks on its own clients',
    ],
    limits: [
      'Any firm’s real systems or rules',
      'That the register itself is right. The proof shows a pledge matches it',
      'A sale after default, or a loan topped up when prices fall',
    ],
  },
};
