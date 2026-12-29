import { Demo } from './demo';
import { buildApp } from './app';

const rpcUrls = (process.env.RPC_URLS ?? 'http://127.0.0.1:8545,http://127.0.0.1:8546').split(',');
const port = Number(process.env.DEMO_PORT ?? 4100);
const proofSystem = process.env.PROOF_SYSTEM === 'dev' ? 'dev' : 'ultrahonk';

let demo = await Demo.start({ rpcUrls, proofSystem });

/** Back to genesis (the story's clock starts again), then a fresh deployment. */
const reset = async () => {
  const old = demo;
  for (const url of rpcUrls) {
    await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'hardhat_reset', params: [] }),
    });
  }
  demo = await Demo.start({ rpcUrls, proofSystem });
  await old.stop();
};
const app = buildApp(() => demo, reset);
await app.listen({ host: '127.0.0.1', port });
console.log(`  demo ready                http://127.0.0.1:${port} (${proofSystem} proofs)`);

const shutdown = async () => {
  await app.close();
  await demo.stop();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
