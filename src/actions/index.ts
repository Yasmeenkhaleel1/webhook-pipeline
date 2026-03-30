import { Job, ActionConfig, ActionType, TransformConfig, TemplateConfig, HttpRequestConfig } from '../types';
import { runTransform } from './transform';
import { runTemplate } from './template';
import { runHttpRequest } from './http_request';

export async function processAction(
  actionType: ActionType,
  actionConfig: ActionConfig,
  payload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  switch (actionType) {
    case 'transform':
      return runTransform(payload, actionConfig as TransformConfig);

    case 'template':
      return runTemplate(payload, actionConfig as TemplateConfig);

    case 'http_request':
      return await runHttpRequest(payload, actionConfig as HttpRequestConfig);

    default:
      throw new Error(`Unknown action type: ${actionType}`);
  }
}
