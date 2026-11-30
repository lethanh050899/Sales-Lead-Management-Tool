import { HttpErrorResponse } from '@angular/common/http';

export interface ApiError {
  status: number;
  code: 'network' | 'validation' | 'not-found' | 'conflict' | 'unavailable' | 'unexpected';
  message: string;
  retryable: boolean;
}

export function normalizeApiError(error: unknown): ApiError {
  const status = error instanceof HttpErrorResponse ? error.status : -1;
  switch (status) {
    case 0:
      return {
        status,
        code: 'network',
        message: 'Unable to reach the API. Check your connection and try again.',
        retryable: true,
      };
    case 400:
    case 422:
      return {
        status,
        code: 'validation',
        message: 'Check the submitted information and try again.',
        retryable: false,
      };
    case 404:
      return {
        status,
        code: 'not-found',
        message: 'The requested record was not found.',
        retryable: false,
      };
    case 409:
      return {
        status,
        code: 'conflict',
        message: 'This submission ID already exists.',
        retryable: false,
      };
    default:
      return {
        status,
        code: status >= 500 ? 'unavailable' : 'unexpected',
        message: 'Unable to complete the request. Please try again.',
        retryable: [502, 503, 504].includes(status),
      };
  }
}
