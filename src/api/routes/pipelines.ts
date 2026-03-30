import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { query, queryOne } from '../../db';
import { Pipeline, CreatePipelineBody, Subscriber, CreateSubscriberBody } from '../../types';

const router = Router();

// ─── Helper ───────────────────────────────────────────────────────────────────

function generateSourceToken(): string {
  return uuidv4().replace(/-/g, '');
}

// ─── GET /pipelines ───────────────────────────────────────────────────────────

router.get('/', async (_req: Request, res: Response) => {
  const pipelines = await query<Pipeline>(
    'SELECT * FROM pipelines ORDER BY created_at DESC'
  );
  res.json(pipelines);
});

// ─── GET /pipelines/:id ───────────────────────────────────────────────────────

router.get('/:id', async (req: Request, res: Response) => {
  const pipeline = await queryOne<Pipeline>(
    'SELECT * FROM pipelines WHERE id = $1',
    [req.params.id]
  );
  if (!pipeline) return res.status(404).json({ error: 'Pipeline not found' });

  const subscribers = await query<Subscriber>(
    'SELECT * FROM subscribers WHERE pipeline_id = $1',
    [req.params.id]
  );

  res.json({ ...pipeline, subscribers });
});

// ─── POST /pipelines ──────────────────────────────────────────────────────────

router.post('/', async (req: Request, res: Response) => {
  const body = req.body as CreatePipelineBody;

  if (!body.name || !body.action_type || !body.action_config) {
    return res.status(400).json({ error: 'name, action_type, and action_config are required' });
  }

  const validTypes = ['transform', 'template', 'http_request'];
  if (!validTypes.includes(body.action_type)) {
    return res.status(400).json({ error: `action_type must be one of: ${validTypes.join(', ')}` });
  }

  const source_token = generateSourceToken();

  const pipeline = await queryOne<Pipeline>(
    `INSERT INTO pipelines (name, source_token, action_type, action_config)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [body.name, source_token, body.action_type, JSON.stringify(body.action_config)]
  );

  res.status(201).json(pipeline);
});

// ─── PUT /pipelines/:id ───────────────────────────────────────────────────────

router.put('/:id', async (req: Request, res: Response) => {
  const existing = await queryOne<Pipeline>(
    'SELECT * FROM pipelines WHERE id = $1',
    [req.params.id]
  );
  if (!existing) return res.status(404).json({ error: 'Pipeline not found' });

  const body = req.body as Partial<CreatePipelineBody>;

  const pipeline = await queryOne<Pipeline>(
    `UPDATE pipelines
     SET name          = COALESCE($1, name),
         action_type   = COALESCE($2, action_type),
         action_config = COALESCE($3, action_config),
         updated_at    = NOW()
     WHERE id = $4
     RETURNING *`,
    [
      body.name ?? null,
      body.action_type ?? null,
      body.action_config ? JSON.stringify(body.action_config) : null,
      req.params.id,
    ]
  );

  res.json(pipeline);
});

// ─── DELETE /pipelines/:id ────────────────────────────────────────────────────

router.delete('/:id', async (req: Request, res: Response) => {
  const existing = await queryOne<Pipeline>(
    'SELECT id FROM pipelines WHERE id = $1',
    [req.params.id]
  );
  if (!existing) return res.status(404).json({ error: 'Pipeline not found' });

  await query('DELETE FROM pipelines WHERE id = $1', [req.params.id]);
  res.status(204).send();
});

// ─── POST /pipelines/:id/subscribers ─────────────────────────────────────────

router.post('/:id/subscribers', async (req: Request, res: Response) => {
  const pipeline = await queryOne<Pipeline>(
    'SELECT id FROM pipelines WHERE id = $1',
    [req.params.id]
  );
  if (!pipeline) return res.status(404).json({ error: 'Pipeline not found' });

  const body = req.body as CreateSubscriberBody;
  if (!body.url) return res.status(400).json({ error: 'url is required' });

  const subscriber = await queryOne<Subscriber>(
    `INSERT INTO subscribers (pipeline_id, url) VALUES ($1, $2) RETURNING *`,
    [req.params.id, body.url]
  );

  res.status(201).json(subscriber);
});

// ─── DELETE /subscribers/:subscriberId ───────────────────────────────────────

router.delete('/subscribers/:subscriberId', async (req: Request, res: Response) => {
  const existing = await queryOne<Subscriber>(
    'SELECT id FROM subscribers WHERE id = $1',
    [req.params.subscriberId]
  );
  if (!existing) return res.status(404).json({ error: 'Subscriber not found' });

  await query('DELETE FROM subscribers WHERE id = $1', [req.params.subscriberId]);
  res.status(204).send();
});

export default router;
