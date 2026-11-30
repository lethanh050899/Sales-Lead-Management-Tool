import type { ApiError } from './api';

export type Operation =
  'leads.list' | 'leads.detail' | 'activities.list' | 'activities.lookup' | 'activities.save';

export interface DiagnosticEvent {
  operation: Operation;
  correlationId: string;
  durationMs: number;
  outcome: 'success' | 'error' | 'cancelled';
  slow: boolean;
  status?: number;
  errorCode?: ApiError['code'];
}

export interface DiagnosticsAdapter {
  record(event: DiagnosticEvent): void;
}
