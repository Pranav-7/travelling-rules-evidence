import Fastify, { type FastifyInstance } from 'fastify';
import type { Demo } from './demo';

/** HTTP API of the demo, consumed by the UI. */
export function buildApp(getDemo: () => Demo, reset: () => Promise<void>): FastifyInstance {
  const app = Fastify({ logger: false });
  let busy = false;

  app.setErrorHandler((err, _req, reply) => {
    const status = err instanceof RangeError ? 409 : ((err as { statusCode?: number }).statusCode ?? 500);
    if (status === 500) console.error(err);
    reply.status(status).send({ error: (err as Error).message });
  });

  /** One step at a time: the cases share one chain clock. */
  const exclusive = async <T>(fn: () => Promise<T>): Promise<T> => {
    if (busy) throw Object.assign(new Error('A step is already running'), { statusCode: 409 });
    busy = true;
    try {
      return await fn();
    } finally {
      busy = false;
    }
  };

  app.get('/api/health', async () => ({ ok: true, proofSystem: getDemo().proofs.kind }));
  app.get('/api/state', () => getDemo().state());
  app.post('/api/next', () => exclusive(() => getDemo().runNext()));
  app.get('/api/audit', () => exclusive(() => getDemo().audit()));
  app.post('/api/reset', () =>
    exclusive(async () => {
      await reset();
      return { ok: true };
    }),
  );
  return app;
}
