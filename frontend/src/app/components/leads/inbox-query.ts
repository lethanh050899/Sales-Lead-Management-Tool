import type { ParamMap, Params } from '@angular/router';
import { INITIAL_QUERY, LeadQuery } from '../../../+state/leads/leads.models';

export const LEAD_STATUSES = ['new', 'contacted', 'qualified'] as const;
export const PAGE_SIZES = [10, 20, 50] as const;

export function readInboxQuery(params: ParamMap): LeadQuery {
  const page = Number(params.get('page'));
  const size = Number(params.get('pageSize'));
  const status = params.get('status') ?? '';
  return {
    search: (params.get('q') ?? '').trim(),
    status: LEAD_STATUSES.some((value) => value === status) ? status : '',
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    pageSize: PAGE_SIZES.some((value) => value === size) ? size : INITIAL_QUERY.pageSize,
  };
}

export function inboxQueryParams(query: LeadQuery): Params {
  return {
    q: query.search || null,
    status: query.status || null,
    page: query.page,
    pageSize: query.pageSize,
  };
}
