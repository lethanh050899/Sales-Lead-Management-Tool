import { computed, DestroyRef, inject, Injectable, InjectionToken, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  BehaviorSubject,
  catchError,
  EMPTY,
  merge,
  Subject,
  switchMap,
  tap,
  takeUntil,
  throwError,
  timer,
  of,
  skip,
} from 'rxjs';
import type { ApiError } from '../../+core/model/api';
import type { Activity, ActivitySubmission } from '../../+core/model/activity';
import {
  idle,
  INITIAL_QUERY,
  Lead,
  LeadPage,
  LeadQuery,
  RequestState,
} from '../../+core/model/lead';
import { LeadsService } from './leads.service';

export const LOAD_INBOX_ON_INIT = new InjectionToken<boolean>('LOAD_INBOX_ON_INIT', {
  providedIn: 'root',
  factory: () => true,
});

@Injectable()
export class LeadsFacade {
  private readonly api = inject(LeadsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly queries = new BehaviorSubject({ query: { ...INITIAL_QUERY }, delay: 0 });
  private readonly selection = new Subject<string>();
  private readonly cancelSave = new Subject<void>();
  private readonly cancelHistoryRetry = new Subject<void>();
  private pending: ActivitySubmission | null = null;
  private confirmed: Activity[] = [];

  private readonly queryValue = signal<LeadQuery>({ ...INITIAL_QUERY });
  private readonly listValue = signal<RequestState<LeadPage>>(idle({ items: [], total: 0 }));
  private readonly detailValue = signal<RequestState<Lead | null>>(idle(null));
  private readonly historyValue = signal<RequestState<Activity[]>>(idle([]));
  private readonly saveValue = signal<RequestState<Activity | null>>(idle(null));
  private readonly selectedValue = signal<string | null>(null);

  readonly query = this.queryValue.asReadonly();
  readonly list = this.listValue.asReadonly();
  readonly detail = this.detailValue.asReadonly();
  readonly history = this.historyValue.asReadonly();
  readonly saveState = this.saveValue.asReadonly();
  readonly selectedId = this.selectedValue.asReadonly();
  readonly leads = computed(() => this.list().data.items);
  readonly loading = computed(() => this.list().status === 'loading');
  readonly error = computed(() => this.list().error?.message ?? '');

  constructor() {
    this.queries
      .pipe(
        skip(inject(LOAD_INBOX_ON_INIT) ? 0 : 1),
        switchMap(({ query, delay }) => {
          this.listValue.set({ status: 'loading', data: { items: [], total: 0 }, error: null });
          return (delay ? timer(delay) : of(0)).pipe(
            switchMap(() => this.api.list(query)),
            tap((data) =>
              this.listValue.set({
                status: data.items.length ? 'success' : 'empty',
                data,
                error: null,
              }),
            ),
            catchError((error: ApiError) => {
              this.listValue.set({ status: 'error', data: { items: [], total: 0 }, error });
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();

    this.selection
      .pipe(
        switchMap((id) => {
          this.detailValue.set({ status: 'loading', data: null, error: null });
          this.historyValue.set({ status: 'loading', data: [], error: null });
          return merge(
            this.api.detail(id).pipe(
              tap((data) => this.detailValue.set({ status: 'success', data, error: null })),
              catchError((error: ApiError) => {
                this.detailValue.set({ status: 'error', data: null, error });
                return EMPTY;
              }),
            ),
            this.api.activities(id).pipe(
              tap((loaded) => {
                const data = this.mergeHistory(loaded);
                this.historyValue.set({
                  status: data.length ? 'success' : 'empty',
                  data,
                  error: null,
                });
              }),
              catchError((error: ApiError) => {
                this.historyValue.set({ status: 'error', data: [], error });
                return EMPTY;
              }),
            ),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  setQuery(patch: Partial<LeadQuery>, debounce = false) {
    const query = { ...this.query(), ...patch };
    this.queryValue.set(query);
    // Push immediately to cancel the previous request before the debounce delay.
    this.queries.next({ query, delay: debounce ? 300 : 0 });
  }

  search(value: string) {
    this.queryValue.set({ ...this.query(), search: value.trim(), page: 1 });
    // Cancel immediately; debounce only the replacement request.
    this.queries.next({ query: this.query(), delay: 300 });
  }

  reload() {
    this.setQuery({});
  }

  selectLead(id: string) {
    this.cancelSave.next();
    this.pending = null;
    this.confirmed = [];
    this.saveValue.set(idle(null));
    this.selectedValue.set(id);
    this.selection.next(id);
  }

  retryHistory() {
    const id = this.selectedId();
    if (!id) return;
    this.cancelHistoryRetry.next();
    this.historyValue.set({ status: 'loading', data: this.history().data, error: null });
    this.api
      .activities(id)
      .pipe(
        takeUntil(this.cancelHistoryRetry),
        takeUntil(this.selection),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (loaded) => {
          const data = this.mergeHistory(loaded);
          this.historyValue.set({ status: data.length ? 'success' : 'empty', data, error: null });
        },
        error: (error: ApiError) =>
          this.historyValue.set({ status: 'error', data: this.history().data, error }),
      });
  }

  saveActivity(input: Omit<ActivitySubmission, 'id' | 'leadId'>) {
    const leadId = this.selectedId();
    if (!leadId || this.saveState().status === 'loading') return;
    if (
      !['call', 'email', 'sms', 'visit', 'note'].includes(input.type) ||
      !input.notes.trim() ||
      input.notes.trim().length > 2000
    ) {
      this.saveValue.set({
        status: 'error',
        data: null,
        error: {
          status: 400,
          code: 'validation',
          message: 'Choose an activity type and enter 1–2000 characters of notes.',
          retryable: false,
        },
      });
      return;
    }
    if (!(
      this.pending &&
      this.pending.leadId === leadId &&
      this.pending.type === input.type &&
      this.pending.notes === input.notes.trim()
    )) {
      this.pending = { ...input, notes: input.notes.trim(), leadId, id: crypto.randomUUID() };
    }
    this.submitPending();
  }

  retrySave() {
    if (this.pending && this.saveState().status === 'error') this.submitPending();
  }

  private submitPending() {
    const submission = this.pending;
    if (!submission) return;
    this.saveValue.set({ status: 'loading', data: null, error: null });
    this.api
      .save(submission)
      .pipe(
        catchError((error: ApiError) => {
          if (error.code !== 'conflict') return throwError(() => error);
          return this.api
            .activity(submission.id)
            .pipe(
              switchMap((saved) =>
                saved.leadId === submission.leadId &&
                saved.type === submission.type &&
                saved.notes === submission.notes
                  ? of(saved)
                  : throwError(() => error),
              ),
            );
        }),
        takeUntil(this.cancelSave),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (activity) => {
          this.saveValue.set({ status: 'success', data: activity, error: null });
          this.confirmed.push(activity);
          const activities = this.mergeHistory(this.history().data);
          this.historyValue.set({ status: 'success', data: activities, error: null });
          this.pending = null;
        },
        error: (error: ApiError) => this.saveValue.set({ status: 'error', data: null, error }),
      });
  }

  private mergeHistory(loaded: Activity[]) {
    return [...new Map([...loaded, ...this.confirmed].map((item) => [item.id, item])).values()]
      .filter((item) => item.leadId === this.selectedId())
      .sort(
        (a, b) =>
          Date.parse(a.createdAt) - Date.parse(b.createdAt) ||
          (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
      );
  }
}
