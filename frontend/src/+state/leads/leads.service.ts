import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, retry, throwError, timer } from 'rxjs';
import { API_CONFIG } from '../../+core/api/api-config';
import { normalizeApiError } from '../../+core/api/api-error';
import { Diagnostics } from '../../+core/diagnostics/diagnostics';
import type { Activity, ActivitySubmission } from '../../+core/model/activity';
import { INITIAL_QUERY, Lead, LeadPage, LeadQuery } from '../../+core/model/lead';

@Injectable({ providedIn: 'root' })
export class LeadsService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);
  private readonly diagnostics = inject(Diagnostics);
  private readonly base = this.config.baseUrl.replace(/\/$/, '');

  private read<T>(request: Observable<T>): Observable<T> {
    return request.pipe(
      retry({
        count: this.config.readRetryCount,
        delay: (error) =>
          normalizeApiError(error).retryable
            ? timer(this.config.readRetryDelayMs)
            : throwError(() => error),
      }),
      catchError((error) => throwError(() => normalizeApiError(error))),
    );
  }

  list(query: LeadQuery = INITIAL_QUERY): Observable<LeadPage> {
    // Bound pagination even when a caller bypasses route parameter validation.
    const page = Number.isSafeInteger(query.page) && query.page > 0 ? query.page : 1;
    const pageSize =
      Number.isSafeInteger(query.pageSize) && query.pageSize > 0
        ? Math.min(query.pageSize, 100)
        : INITIAL_QUERY.pageSize;
    return this.diagnostics.track('leads.list', (correlationId) =>
      this.read(
        this.http.get<Lead[]>(`${this.base}/leads`, {
          observe: 'response',
          headers: { 'X-Correlation-ID': correlationId },
          params: {
            _sort: 'receivedAt,id',
            _order: 'desc,asc',
            _page: page,
            _limit: pageSize,
            ...(query.search ? { q: query.search.trim() } : {}),
            ...(query.status ? { status: query.status } : {}),
          },
        }),
      ).pipe(
        map((response) => ({
          items: response.body ?? [],
          total: Number(response.headers.get('X-Total-Count') ?? response.body?.length ?? 0),
        })),
      ),
    );
  }

  detail(id: string): Observable<Lead> {
    return this.diagnostics.track('leads.detail', (correlationId) =>
      this.read(
        this.http.get<Lead>(`${this.base}/leads/${encodeURIComponent(id)}`, {
          headers: { 'X-Correlation-ID': correlationId },
        }),
      ),
    );
  }

  activities(leadId: string): Observable<Activity[]> {
    return this.diagnostics.track('activities.list', (correlationId) =>
      this.read(
        this.http.get<Activity[]>(`${this.base}/activities`, {
          headers: { 'X-Correlation-ID': correlationId },
          params: { leadId, _sort: 'createdAt,id', _order: 'asc,asc' },
        }),
      ),
    );
  }

  activity(id: string): Observable<Activity> {
    return this.diagnostics.track('activities.lookup', (correlationId) =>
      this.read(
        this.http.get<Activity>(`${this.base}/activities/${encodeURIComponent(id)}`, {
          headers: { 'X-Correlation-ID': correlationId },
        }),
      ),
    );
  }

  save(submission: ActivitySubmission): Observable<Activity> {
    // Writes are never automatically retried; the facade retains the submission ID.
    return this.diagnostics.track('activities.save', (correlationId) =>
      this.http
        .post<Activity>(`${this.base}/activities`, submission, {
          headers: { 'X-Correlation-ID': correlationId },
        })
        .pipe(catchError((error) => throwError(() => normalizeApiError(error)))),
    );
  }
}
