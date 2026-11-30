import { InjectionToken } from '@angular/core';

export interface ApiConfig {
  baseUrl: string;
  readRetryCount: number;
  readRetryDelayMs: number;
}

export const API_CONFIG = new InjectionToken<ApiConfig>('API_CONFIG', {
  providedIn: 'root',
  factory: () => ({ baseUrl: '/api', readRetryCount: 1, readRetryDelayMs: 300 }),
});
