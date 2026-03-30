import { TransformConfig } from '../types';

/**
 * Transform Action
 * Picks only the specified fields from the incoming payload.
 *
 * Config example:
 *   { "fields": ["name", "email", "orderId"] }
 */
export function runTransform(
  payload: Record<string, unknown>,
  config: TransformConfig
): Record<string, unknown> {
  if (!config.fields || config.fields.length === 0) {
    return payload;
  }

  const result: Record<string, unknown> = {};
  for (const field of config.fields) {
    if (field in payload) {
      result[field] = payload[field];
    }
  }
  return result;
}
