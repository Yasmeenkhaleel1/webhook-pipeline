import 'dotenv/config';
import express from 'express';
import { runMigrations } from '../db';
import pipelinesRouter from './routes/pipelines';
import webhooksRouter from './routes/webhooks';
import jobsRouter from './routes/jobs';

const app = express();
const PORT = parseInt(process.env.PORT ?? '3000');

// ─── Middleware ───────────────────────────────────────────────────────────────

app.use(express.json());

// ─── Health check ─────────────────────────────────────────────────────────────

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ─── Routes ───────────────────────────────────────────────────────────────────

app.use('/pipelines', pipelinesRouter);
app.use('/webhooks', webhooksRouter);
app.use('/jobs', jobsRouter);

// ─── Global error handler ─────────────────────────────────────────────────────

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[api] Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// ─── Start ────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  await runMigrations();
  app.listen(PORT, () => {
    console.log(`[api] Server running on port ${PORT}`);
  });
}

main().catch((err) => {
  console.error('[api] Fatal startup error:', err);
  process.exit(1);
});

export default app;
