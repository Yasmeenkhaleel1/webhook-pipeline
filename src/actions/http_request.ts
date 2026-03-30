import fetch from 'node-fetch';
import { HttpRequestConfig } from '../types';

/**
 * HTTP Request Action
 * Fetches data from an external URL and merges it into the payload.
 *
 * Config example:
 *   {
 *     "url": "https://api.example.com/data",
 *     "method": "GET",
 *     "merge_key": "enriched"
 *   }
 *
 * For POST: the payload is sent as the request body.
 * The response is merged into the result under `merge_key` (default: "fetched").
 */
export async function runHttpRequest(
  payload: Record<string, unknown>,
  config: HttpRequestConfig
): Promise<Record<string, unknown>> {
  if (!config.url) {
    throw new Error('http_request action requires a "url" in config');
  }

  const method = config.method ?? 'GET';
  const mergeKey = config.merge_key ?? 'fetched';
  const timeoutMs = 8000;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(config.url, {
      method,
      signal: controller.signal as AbortSignal,

      headers: { 'Content-Type': 'application/json' },
      ...(method === 'POST' && { body: JSON.stringify(payload) }),
    });

    clearTimeout(timer);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();

    return {
      ...payload,
      [mergeKey]: data,
    };
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}
