import fetch from 'node-fetch';
import { query } from '../db';
import { Subscriber, DeliveryAttempt } from '../types';

const MAX_ATTEMPTS = parseInt(process.env.MAX_DELIVERY_ATTEMPTS ?? '3');
const TIMEOUT_MS = parseInt(process.env.DELIVERY_TIMEOUT_MS ?? '5000');

// ─── Exponential backoff delays: 2s, 4s, 8s ──────────────────────────────────

function backoffMs(attempt: number): number {
  return Math.min(1000 * Math.pow(2, attempt - 1), 10000);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ─── Deliver to a single subscriber (with retries) ───────────────────────────

async function deliverWithRetry(
  jobId: string,
  subscriber: Subscriber,
  result: Record<string, unknown>,
  attempt = 1
): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let responseCode: number | null = null;
  let errorMessage: string | null = null;
  let success = false;

  try {
    const response = await fetch(subscriber.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ job_id: jobId, result }),
      signal: controller.signal as AbortSignal,

    });

    clearTimeout(timer);
    responseCode = response.status;

    if (response.ok) {
      success = true;
    } else {
      errorMessage = `HTTP ${response.status}: ${response.statusText}`;
    }
  } catch (err) {
    clearTimeout(timer);
    errorMessage = err instanceof Error ? err.message : String(err);
  }

  // Log this attempt
  await query(
    `INSERT INTO delivery_attempts
       (job_id, subscriber_id, status, response_code, error_message, attempt_number)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      jobId,
      subscriber.id,
      success ? 'success' : 'failed',
      responseCode,
      errorMessage,
      attempt,
    ]
  );

  if (success) {
    console.log(
      `[delivery] ✓ job=${jobId} subscriber=${subscriber.id} attempt=${attempt}`
    );
    return;
  }

  // Retry if attempts remaining
  if (attempt < MAX_ATTEMPTS) {
    const delay = backoffMs(attempt);
    console.log(
      `[delivery] ✗ job=${jobId} subscriber=${subscriber.id} attempt=${attempt} — retrying in ${delay}ms`
    );
    await sleep(delay);
    return deliverWithRetry(jobId, subscriber, result, attempt + 1);
  }

  console.error(
    `[delivery] ✗ job=${jobId} subscriber=${subscriber.id} — all ${MAX_ATTEMPTS} attempts failed`
  );
}

// ─── Deliver to ALL subscribers for a job ────────────────────────────────────

export async function deliverToSubscribers(
  jobId: string,
  pipelineId: string,
  result: Record<string, unknown>
): Promise<void> {
  const subscribers = await query<Subscriber>(
    'SELECT * FROM subscribers WHERE pipeline_id = $1',
    [pipelineId]
  );

  if (subscribers.length === 0) {
    console.warn(`[delivery] No subscribers for pipeline=${pipelineId}`);
    return;
  }

  // Deliver to all subscribers concurrently
  await Promise.all(
    subscribers.map((sub) => deliverWithRetry(jobId, sub, result))
  );
}
