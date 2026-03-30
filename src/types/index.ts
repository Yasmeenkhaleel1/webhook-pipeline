export type ActionType = 'transform' | 'template' | 'http_request';

export type JobStatus = 'pending' | 'processing' | 'completed' | 'failed';

export type DeliveryStatus = 'success' | 'failed';

// ─── Pipeline ───────────────────────────────────────────────────────────────

export interface Pipeline {
  id: string;
  name: string;
  source_token: string;
  action_type: ActionType;
  action_config: ActionConfig;
  created_at: Date;
  updated_at: Date;
}

export interface CreatePipelineBody {
  name: string;
  action_type: ActionType;
  action_config: ActionConfig;
}

// ─── Action Configs ──────────────────────────────────────────────────────────

export interface TransformConfig {
  fields: string[]; // fields to pick from the payload
}

export interface TemplateConfig {
  template: string; // "Hello {{name}}, order {{orderId}} is ready"
}

export interface HttpRequestConfig {
  url: string;
  method?: 'GET' | 'POST';
  merge_key?: string; // key to merge response into payload
}

export type ActionConfig = TransformConfig | TemplateConfig | HttpRequestConfig;

// ─── Subscriber ──────────────────────────────────────────────────────────────

export interface Subscriber {
  id: string;
  pipeline_id: string;
  url: string;
  created_at: Date;
}

export interface CreateSubscriberBody {
  url: string;
}

// ─── Job ─────────────────────────────────────────────────────────────────────

export interface Job {
  id: string;
  pipeline_id: string;
  status: JobStatus;
  payload: Record<string, unknown>;
  result: Record<string, unknown> | null;
  error_message: string | null;
  created_at: Date;
  processed_at: Date | null;
}

// ─── Delivery Attempt ────────────────────────────────────────────────────────

export interface DeliveryAttempt {
  id: string;
  job_id: string;
  subscriber_id: string;
  status: DeliveryStatus;
  response_code: number | null;
  error_message: string | null;
  attempt_number: number;
  attempted_at: Date;
}
