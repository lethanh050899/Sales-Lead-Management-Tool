import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_CONFIG } from '../../+core/api/api-config';
import { LeadsService } from './leads.service';
import { DIAGNOSTICS_ADAPTER } from '../../+core/diagnostics/diagnostics';

const lead = {
  id: 'lead-1',
  customerName: 'Alex',
  email: 'alex@example.com',
  phone: '123',
  vehicleInterest: 'Corolla',
  message: 'Hello',
  source: 'Website',
  status: 'new',
  receivedAt: '2026-11-30T03:00:00Z',
};

describe('LeadsService', () => {
  let service: LeadsService;
  let http: HttpTestingController;
  const record = vi.fn();
  beforeEach(() => {
    record.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DIAGNOSTICS_ADAPTER, useValue: { record } },
        {
          provide: API_CONFIG,
          useValue: { baseUrl: '/custom-api/', readRetryCount: 1, readRetryDelayMs: 10 },
        },
      ],
    });
    service = TestBed.inject(LeadsService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  it('bounds oversized pagination and emits the same correlation ID as its HTTP header', () => {
    service
      .list({ search: 'private@example.com', status: '', page: -1, pageSize: 1000 })
      .subscribe();
    const request = http.expectOne((req) => req.url === '/custom-api/leads');
    expect(request.request.params.get('_page')).toBe('1');
    expect(request.request.params.get('_limit')).toBe('100');
    const correlationId = request.request.headers.get('X-Correlation-ID');
    expect(correlationId).toMatch(/^[0-9a-f-]{36}$/);
    request.flush([]);
    expect(record).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ operation: 'leads.list', outcome: 'success', correlationId }),
    );
    expect(JSON.stringify(record.mock.calls)).not.toContain('private@example.com');
  });

  it('retains correlation ID across read retries and reports only the final outcome', async () => {
    vi.useFakeTimers();
    service.detail('lead-1').subscribe();
    const first = http.expectOne('/custom-api/leads/lead-1');
    const correlationId = first.request.headers.get('X-Correlation-ID');
    first.flush({}, { status: 503, statusText: 'Unavailable' });
    expect(record).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(10);
    const retry = http.expectOne('/custom-api/leads/lead-1');
    expect(retry.request.headers.get('X-Correlation-ID')).toBe(correlationId);
    retry.flush(lead);
    expect(record).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ operation: 'leads.detail', outcome: 'success', correlationId }),
    );
  });

  it('uses configured URL, filters, deterministic sort, pagination and total metadata', () => {
    const next = vi.fn();
    service.list({ search: ' Alex ', status: 'new', page: 2, pageSize: 10 }).subscribe(next);
    const request = http.expectOne((req) => req.url === '/custom-api/leads');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('q')).toBe('Alex');
    expect(request.request.params.get('status')).toBe('new');
    expect(request.request.params.get('_sort')).toBe('receivedAt,id');
    expect(request.request.params.get('_order')).toBe('desc,asc');
    expect(request.request.params.get('_page')).toBe('2');
    expect(request.request.params.get('_limit')).toBe('10');
    request.flush([lead], { headers: { 'X-Total-Count': '21' } });
    expect(next).toHaveBeenCalledExactlyOnceWith({ items: [lead], total: 21 });
  });
  it('returns an empty page', () => {
    const next = vi.fn();
    service.list().subscribe(next);
    http
      .expectOne((req) => req.url === '/custom-api/leads')
      .flush([], { headers: { 'X-Total-Count': '0' } });
    expect(next).toHaveBeenCalledExactlyOnceWith({ items: [], total: 0 });
  });
  it('encodes detail IDs and requests deterministic chronological history', () => {
    service.detail('a/b').subscribe();
    http.expectOne('/custom-api/leads/a%2Fb').flush(lead);
    service.activities('lead-1').subscribe();
    const request = http.expectOne((req) => req.url === '/custom-api/activities');
    expect(request.request.params.get('leadId')).toBe('lead-1');
    expect(request.request.params.get('_sort')).toBe('createdAt,id');
    expect(request.request.params.get('_order')).toBe('asc,asc');
    request.flush([]);
  });
  it.each([
    [400, 'validation'],
    [404, 'not-found'],
    [409, 'conflict'],
    [401, 'unexpected'],
    [500, 'unavailable'],
  ])('normalizes %s without retrying', (status, code) => {
    const error = vi.fn();
    service.detail('lead-1').subscribe({ error });
    http
      .expectOne('/custom-api/leads/lead-1')
      .flush(
        { message: 'private backend details' },
        { status: Number(status), statusText: 'Error' },
      );
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ status, code }));
    expect(error.mock.calls[0][0].message).not.toContain('private');
    http.expectNone('/custom-api/leads/lead-1');
  });
  it.each([0, 502, 503, 504])(
    'retries transient read status %s once then normalizes failure',
    async (status) => {
      vi.useFakeTimers();
      const error = vi.fn();
      service.detail('lead-1').subscribe({ error });
      const fail = () => {
        const req = http.expectOne('/custom-api/leads/lead-1');
        if (status === 0) req.error(new ProgressEvent('error'));
        else req.flush({}, { status, statusText: 'Unavailable' });
      };
      fail();
      expect(error).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(10);
      fail();
      expect(error).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ status, retryable: true }),
      );
    },
  );
  it('does not automatically retry a failed write', async () => {
    vi.useFakeTimers();
    const error = vi.fn();
    const submission = {
      id: 'submission-1',
      leadId: 'lead-1',
      type: 'call' as const,
      notes: 'Called',
    };
    service.save(submission).subscribe({ error });
    const req = http.expectOne('/custom-api/activities');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(submission);
    req.flush({}, { status: 503, statusText: 'Unavailable' });
    await vi.advanceTimersByTimeAsync(100);
    expect(error).toHaveBeenCalledOnce();
    http.expectNone('/custom-api/activities');
  });
});
