import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, retry, throwError, timer } from 'rxjs';
import { API_CONFIG } from '../../+core/api/api-config';
import { normalizeApiError } from '../../+core/api/api-error';
import type { Activity, ActivitySubmission } from '../../+core/model/activity';
import { INITIAL_QUERY, Lead, LeadPage, LeadQuery } from './leads.models';

@Injectable({ providedIn: 'root' })
export class LeadsService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);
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
    return this.read(
      this.http.get<Lead[]>(`${this.base}/leads`, {
        observe: 'response',
        params: {
          _sort: 'receivedAt,id',
          _order: 'desc,asc',
          _page: query.page,
          _limit: query.pageSize,
          ...(query.search ? { q: query.search.trim() } : {}),
          ...(query.status ? { status: query.status } : {}),
        },
      }),
    ).pipe(
      map((response) => ({
        items: response.body ?? [],
        total: Number(response.headers.get('X-Total-Count') ?? response.body?.length ?? 0),
      })),
    );
  }

  detail(id: string): Observable<Lead> {
    return this.read(this.http.get<Lead>(`${this.base}/leads/${encodeURIComponent(id)}`));
  }

  activities(leadId: string): Observable<Activity[]> {
    return this.read(
      this.http.get<Activity[]>(`${this.base}/activities`, {
        params: { leadId, _sort: 'createdAt,id', _order: 'asc,asc' },
      }),
    );
  }

  activity(id: string): Observable<Activity> {
    return this.read(this.http.get<Activity>(`${this.base}/activities/${encodeURIComponent(id)}`));
  }

  save(submission: ActivitySubmission): Observable<Activity> {
    // Writes are never automatically retried; the facade retains the submission ID.
    return this.http
      .post<Activity>(`${this.base}/activities`, submission)
      .pipe(catchError((error) => throwError(() => normalizeApiError(error))));
  }
}
