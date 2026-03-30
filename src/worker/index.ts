import 'dotenv/config';
import { PoolClient } from 'pg';
import { runMigrations, withTransaction } from '../db';
import { processAction } from '../actions';
import { deliverToSubscribers } from '../delivery';
import { Job, Pipeline, ActionType, ActionConfig } from '../types';

const POLL_INTERVAL = parseInt(process.env.WORKER_POLL_INTERVAL_MS ?? '2000');

// ─── Pick one pending job (with row-level lock) ───────────────────────────────

async function claimNextJob(client: PoolClient): Promise<Job | null> {
  const result = await client.query<Job>(`
    UPDATE jobs
    SET status = 'processing'
    WHERE id = (
      SELECT id FROM jobs
      WHERE status = 'pending'
      ORDER BY created_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING *
  `);
  return result.rows[0] ?? null;
}

// ─── Process a single job ─────────────────────────────────────────────────────

async function processJob(job: Job): Promise<void> {
  console.log(`[worker] Processing job=${job.id} pipeline=${job.pipeline_id}`);

  // Fetch the pipeline
  const pipelineResult = await withTransaction(async (client) => {
    const r = await client.query<Pipeline>(
      'SELECT * FROM pipelines WHERE id = $1',
      [job.pipeline_id]
    );
    return r.rows[0] ?? null;
  });

  if (!pipelineResult) {
    throw new Error(`Pipeline ${job.pipeline_id} not found`);
  }

  const pipeline = pipelineResult;

  // Run the action
  const result = await processAction(
    pipeline.action_type as ActionType,
    pipeline.action_config as ActionConfig,
    job.payload
  );

  // Mark job completed
  await withTransaction(async (client) => {
    await client.query(
      `UPDATE jobs SET status = 'completed', result = $1, processed_at = NOW()
       WHERE id = $2`,
      [JSON.stringify(result), job.id]
    );
  });

  // Deliver to subscribers
  await deliverToSubscribers(job.id, job.pipeline_id, result);
}

// ─── Main worker loop ─────────────────────────────────────────────────────────

async function workerLoop(): Promise<void> {
  try {
    // Claim a job inside a transaction (prevents duplicate processing)
    const job = await withTransaction(async (client) => claimNextJob(client));

    if (!job) return; // No pending jobs — wait for next tick

    try {
      await processJob(job);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[worker] Job ${job.id} failed: ${message}`);

      await withTransaction(async (client) => {
        await client.query(
          `UPDATE jobs SET status = 'failed', error_message = $1, processed_at = NOW()
           WHERE id = $2`,
          [message, job.id]
        );
      });
    }
  } catch (err) {
    console.error('[worker] Loop error:', err);
  }
}

// ─── Bootstrap ────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  await runMigrations();
  console.log(`[worker] Started — polling every ${POLL_INTERVAL}ms`);
  setInterval(workerLoop, POLL_INTERVAL);
}

main().catch((err) => {
  console.error('[worker] Fatal startup error:', err);
  process.exit(1);
});
