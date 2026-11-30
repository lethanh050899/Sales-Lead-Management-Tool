import type { ApiError } from '../../+core/api/api-error';

export interface LeadQuery {
  search: string;
  status: string;
  page: number;
  pageSize: number;
}

export const INITIAL_QUERY: LeadQuery = { search: '', status: '', page: 1, pageSize: 10 };

export interface LeadPage {
  items: Lead[];
  total: number;
}

export interface RequestState<T> {
  status: 'idle' | 'loading' | 'success' | 'empty' | 'error';
  data: T;
  error: ApiError | null;
}

export function idle<T>(data: T): RequestState<T> {
  return { status: 'idle', data, error: null };
}

export interface Lead {
  id: string;
  customerName: string;
  email: string;
  phone: string;
  vehicleInterest: string;
  message: string;
  source: string;
  status: string;
  receivedAt: string;
}
