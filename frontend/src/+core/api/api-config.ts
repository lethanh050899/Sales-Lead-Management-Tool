import { InjectionToken } from '@angular/core';

import type { ApiConfig } from '../model/api';

export const API_CONFIG = new InjectionToken<ApiConfig>('API_CONFIG', {
  providedIn: 'root',
  factory: () => ({ baseUrl: '/api', readRetryCount: 1, readRetryDelayMs: 300 }),
});
