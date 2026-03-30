import { Router, Request, Response } from 'express';
import { query, queryOne } from '../../db';
import { Job, DeliveryAttempt } from '../../types';

const router = Router();

// ─── GET /jobs ────────────────────────────────────────────────────────────────
// Query params: pipeline_id, status, limit (default 50), offset (default 0)

router.get('/', async (req: Request, res: Response) => {
  const { pipeline_id, status, limit = '50', offset = '0' } = req.query;

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (pipeline_id) {
    params.push(pipeline_id);
    conditions.push(`pipeline_id = $${params.length}`);
  }

  if (status) {
    params.push(status);
    conditions.push(`status = $${params.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  params.push(parseInt(limit as string));
  params.push(parseInt(offset as string));

  const jobs = await query<Job>(
    `SELECT * FROM jobs ${where} ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  res.json(jobs);
});

// ─── GET /jobs/:id ────────────────────────────────────────────────────────────

router.get('/:id', async (req: Request, res: Response) => {
  const job = await queryOne<Job>(
    'SELECT * FROM jobs WHERE id = $1',
    [req.params.id]
  );

  if (!job) return res.status(404).json({ error: 'Job not found' });

  const deliveryAttempts = await query<DeliveryAttempt>(
    `SELECT da.*, s.url as subscriber_url
     FROM delivery_attempts da
     JOIN subscribers s ON s.id = da.subscriber_id
     WHERE da.job_id = $1
     ORDER BY da.attempted_at ASC`,
    [req.params.id]
  );

  res.json({ ...job, delivery_attempts: deliveryAttempts });
});

export default router;
