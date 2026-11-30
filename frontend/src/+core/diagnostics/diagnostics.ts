import { inject, Injectable, InjectionToken } from '@angular/core';
import { defer, finalize, Observable, tap } from 'rxjs';
import type { ApiError } from '../model/api';
import { environment } from '../environment/environment';

import type { DiagnosticEvent, DiagnosticsAdapter, Operation } from '../model/diagnostics';

export class ConsoleDiagnosticsAdapter implements DiagnosticsAdapter {
  constructor(private readonly enabled = environment.diagnostics.consoleEnabled) {}

  record(event: DiagnosticEvent): void {
    if (!this.enabled) return;
    // Explicit allowlist: never serialize requests, URLs, IDs, payloads or raw errors.
    const entry = {
      operation: event.operation,
      correlationId: event.correlationId,
      durationMs: event.durationMs,
      outcome: event.outcome,
      slow: event.slow,
      ...(event.status === undefined ? {} : { status: event.status }),
      ...(event.errorCode === undefined ? {} : { errorCode: event.errorCode }),
    };
    if (entry.outcome === 'error' || entry.slow) console.warn('[diagnostics]', entry);
    else console.info('[diagnostics]', entry);
  }
}

export const DIAGNOSTICS_ADAPTER = new InjectionToken<DiagnosticsAdapter>('DIAGNOSTICS_ADAPTER', {
  providedIn: 'root',
  factory: () => new ConsoleDiagnosticsAdapter(),
});
export const SLOW_OPERATION_MS = new InjectionToken<number>('SLOW_OPERATION_MS', {
  providedIn: 'root',
  factory: () => 1000,
});

@Injectable({ providedIn: 'root' })
export class Diagnostics {
  private readonly adapter = inject(DIAGNOSTICS_ADAPTER);
  private readonly slowMs = inject(SLOW_OPERATION_MS);

  track<T>(operation: Operation, request: (correlationId: string) => Observable<T>): Observable<T> {
    return defer(() => {
      const started = performance.now();
      const correlationId = crypto.randomUUID();
      let outcome: DiagnosticEvent['outcome'] = 'cancelled';
      let failure: ApiError | undefined;
      return defer(() => request(correlationId)).pipe(
        tap({
          complete: () => {
            outcome = 'success';
          },
          error: (error: ApiError) => {
            outcome = 'error';
            failure = error;
          },
        }),
        finalize(() => {
          const durationMs = Math.round((performance.now() - started) * 100) / 100;
          try {
            this.adapter.record({
              operation,
              correlationId,
              durationMs,
              outcome,
              slow: durationMs >= this.slowMs,
              ...(failure ? { status: failure.status, errorCode: failure.code } : {}),
            });
          } catch {
            /* Telemetry failures must not break user operations. */
          }
        }),
      );
    });
  }
}
