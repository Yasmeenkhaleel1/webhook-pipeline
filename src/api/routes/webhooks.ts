import { Router, Request, Response } from 'express';
import { query, queryOne } from '../../db';
import { Pipeline, Job } from '../../types';

const router = Router();

/**
 * POST /webhooks/:source_token
 *
 * Accepts an incoming webhook for a pipeline.
 * - Looks up the pipeline by source_token
 * - Creates a new job with status = 'pending'
 * - Returns 202 Accepted immediately (no synchronous processing)
 */
router.post('/:source_token', async (req: Request, res: Response) => {
  const { source_token } = req.params;

  // Find the pipeline
  const pipeline = await queryOne<Pipeline>(
    'SELECT * FROM pipelines WHERE source_token = $1',
    [source_token]
  );

  if (!pipeline) {
    return res.status(404).json({ error: 'No pipeline found for this webhook URL' });
  }

  // Accept any JSON body as the payload
  const payload = req.body && typeof req.body === 'object' ? req.body : {};

  // Queue the job
  const job = await queryOne<Job>(
    `INSERT INTO jobs (pipeline_id, payload) VALUES ($1, $2) RETURNING *`,
    [pipeline.id, JSON.stringify(payload)]
  );

  res.status(202).json({
    message: 'Webhook accepted',
    job_id: job!.id,
    status: 'pending',
  });
});

export default router;
