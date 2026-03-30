import { TemplateConfig } from '../types';

/**
 * Template Action
 * Replaces {{key}} placeholders in the template string with values from payload.
 * Returns an object with a single "output" key containing the rendered string.
 *
 * Config example:
 *   { "template": "Hello {{name}}, your order {{orderId}} has been confirmed." }
 */
export function runTemplate(
  payload: Record<string, unknown>,
  config: TemplateConfig
): Record<string, unknown> {
  if (!config.template) {
    throw new Error('Template action requires a "template" string in config');
  }

  const rendered = config.template.replace(
    /\{\{(\w+)\}\}/g,
    (_, key: string) => {
      const value = payload[key];
      return value !== undefined ? String(value) : `{{${key}}}`;
    }
  );

  return {
    output: rendered,
    original: payload,
  };
}
