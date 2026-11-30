import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import {
  ConsoleDiagnosticsAdapter,
  Diagnostics,
  DIAGNOSTICS_ADAPTER,
  SLOW_OPERATION_MS,
} from './diagnostics';
import type { DiagnosticEvent } from '../model/diagnostics';

describe('Diagnostics', () => {
  const record = vi.fn();
  let diagnostics: Diagnostics;
  beforeEach(() => {
    record.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: DIAGNOSTICS_ADAPTER, useValue: { record } },
        { provide: SLOW_OPERATION_MS, useValue: 1000 },
      ],
    });
    diagnostics = TestBed.inject(Diagnostics);
  });
  afterEach(() => vi.restoreAllMocks());

  it('records a slow completed operation with correlation ID and no payload fields', () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
    const response = new Subject<string>();
    const next = vi.fn();
    const request = vi.fn((correlationId: string) => {
      expect(correlationId).toMatch(/^[0-9a-f-]{36}$/);
      return response.asObservable();
    });
    diagnostics.track('leads.list', request).subscribe(next);
    clock.mockReturnValue(1200);
    response.next('private customer response');
    response.complete();
    expect(next).toHaveBeenCalledWith('private customer response');
    expect(record).toHaveBeenCalledExactlyOnceWith({
      operation: 'leads.list',
      correlationId: request.mock.calls[0][0],
      durationMs: 1200,
      outcome: 'success',
      slow: true,
    });
    expect(JSON.stringify(record.mock.calls)).not.toContain('private');
  });
  it('records safe error metadata without serializing backend errors', () => {
    const failure = {
      status: 503,
      code: 'unavailable',
      message: 'private customer notes',
      retryable: true,
    };
    diagnostics
      .track('activities.save', () => throwError(() => failure))
      .subscribe({ error: () => undefined });
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: 'activities.save',
        outcome: 'error',
        status: 503,
        errorCode: 'unavailable',
      }),
    );
    expect(JSON.stringify(record.mock.calls)).not.toContain('private');
  });
  it('records cancellation once and does not start work until subscribed', () => {
    const request = vi.fn(() => new Subject().asObservable());
    const operation = diagnostics.track('leads.list', request);
    expect(request).not.toHaveBeenCalled();
    operation.subscribe().unsubscribe();
    expect(record).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ outcome: 'cancelled' }),
    );
  });
  it('does not let adapter failures affect successful requests', () => {
    record.mockImplementation(() => {
      throw new Error('Telemetry offline');
    });
    const next = vi.fn();
    diagnostics.track('leads.detail', () => of('ok')).subscribe(next);
    expect(next).toHaveBeenCalledWith('ok');
  });
  it('console adapter drops unexpected fields', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const event = {
      operation: 'activities.save',
      correlationId: 'safe-id',
      durationMs: 1001,
      outcome: 'error',
      slow: true,
      notes: 'private notes',
      url: '/leads?email=private@example.com',
    };
    new ConsoleDiagnosticsAdapter(true).record(event as DiagnosticEvent);
    expect(JSON.stringify(warn.mock.calls)).not.toContain('private');
    expect(warn).toHaveBeenCalledWith(
      '[diagnostics]',
      expect.objectContaining({ outcome: 'error', slow: true }),
    );
  });

  it('suppresses all console diagnostics when disabled, including errors and slow operations', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const adapter = new ConsoleDiagnosticsAdapter(false);
    for (const outcome of ['success', 'error', 'cancelled'] as const) {
      adapter.record({
        operation: 'leads.list',
        correlationId: 'safe-id',
        durationMs: 2000,
        outcome,
        slow: true,
      });
    }
    expect(info).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it('logs successful operations when enabled', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    new ConsoleDiagnosticsAdapter(true).record({
      operation: 'leads.list',
      correlationId: 'safe-id',
      durationMs: 10,
      outcome: 'success',
      slow: false,
    });
    expect(info).toHaveBeenCalledExactlyOnceWith(
      '[diagnostics]',
      expect.objectContaining({ outcome: 'success' }),
    );
  });
});
