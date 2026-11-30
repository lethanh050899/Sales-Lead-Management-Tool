export interface ApiConfig {
  baseUrl: string;
  readRetryCount: number;
  readRetryDelayMs: number;
}

export interface ApiError {
  status: number;
  code: 'network' | 'validation' | 'not-found' | 'conflict' | 'unavailable' | 'unexpected';
  message: string;
  retryable: boolean;
}
