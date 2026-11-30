import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_CONFIG } from '../../+core/api/api-config';
import { LeadsFacade } from './leads.facade';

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

describe('LeadsFacade', () => {
  let facade: LeadsFacade;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        LeadsFacade,
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: API_CONFIG,
          useValue: { baseUrl: '/api', readRetryCount: 0, readRetryDelayMs: 0 },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    facade = TestBed.inject(LeadsFacade);
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    http.verify({ ignoreCancelled: true });
    vi.useRealTimers();
  });
  const isList = (req: { url: string }) => req.url === '/api/leads';
  function select() {
    http.expectOne(isList).flush([]);
    facade.selectLead('lead-1');
    http.expectOne('/api/leads/lead-1').flush(lead);
    http.expectOne((req) => req.url === '/api/activities').flush([]);
  }
  it('exposes loading, empty, success and recoverable error states', () => {
    expect(facade.list().status).toBe('loading');
    http.expectOne(isList).flush([]);
    expect(facade.list().status).toBe('empty');
    facade.setQuery({ status: 'new', page: 2 });
    http.expectOne(isList).flush([lead], { headers: { 'X-Total-Count': '3' } });
    expect(facade.list().status).toBe('success');
    expect(facade.list().data.total).toBe(3);
    facade.reload();
    http.expectOne(isList).flush({}, { status: 503, statusText: 'Unavailable' });
    expect(facade.list().error?.code).toBe('unavailable');
    facade.reload();
    http.expectOne(isList).flush([]);
    expect(facade.list().status).toBe('empty');
  });
  it('cancels stale reads immediately and debounces search so only the newest result wins', async () => {
    vi.useFakeTimers();
    const old = http.expectOne(isList);
    facade.search('A');
    expect(old.cancelled).toBe(true);
    await vi.advanceTimersByTimeAsync(200);
    http.expectNone(isList);
    facade.search('Alex');
    await vi.advanceTimersByTimeAsync(300);
    const current = http.expectOne(isList);
    expect(current.request.params.get('q')).toBe('Alex');
    current.flush([lead]);
    expect(() => old.flush([])).toThrow();
    expect(facade.leads()).toEqual([lead]);
  });
  it('cancels old detail and history reads when selection changes', () => {
    http.expectOne(isList).flush([]);
    facade.selectLead('lead-1');
    const detail = http.expectOne('/api/leads/lead-1');
    const history = http.expectOne((req) => req.url === '/api/activities');
    facade.selectLead('missing');
    expect(detail.cancelled).toBe(true);
    expect(history.cancelled).toBe(true);
    http.expectOne('/api/leads/missing').flush({}, { status: 404, statusText: 'Missing' });
    http
      .expectOne((req) => req.url === '/api/activities')
      .flush({}, { status: 404, statusText: 'Missing' });
    expect(facade.detail().error?.code).toBe('not-found');
    expect(facade.history().status).toBe('error');
  });
  it('preserves submission ID on deliberate retry, reconciles conflict and updates history', () => {
    select();
    expect(facade.detail().data).toEqual(lead);
    expect(facade.history().status).toBe('empty');
    facade.saveActivity({ type: 'call', notes: ' Called ' });
    const first = http.expectOne('/api/activities');
    const submission = first.request.body;
    facade.saveActivity({ type: 'call', notes: 'Double click' });
    http.expectNone('/api/activities');
    first.error(new ProgressEvent('error'));
    expect(facade.saveState().status).toBe('error');
    facade.retrySave();
    const retry = http.expectOne('/api/activities');
    expect(retry.request.body).toEqual(submission);
    retry.flush({}, { status: 409, statusText: 'Conflict' });
    const saved = {
      ...submission,
      createdAt: '2026-11-30T09:00:00Z',
      salespersonName: 'Demo Salesperson',
    };
    http.expectOne(`/api/activities/${submission.id}`).flush(saved);
    expect(facade.saveState().status).toBe('success');
    expect(facade.history().data).toEqual([saved]);
    facade.retrySave();
    http.expectNone('/api/activities');
  });
  it('keeps conflicting content as an error instead of accepting another submission', () => {
    select();
    facade.saveActivity({ type: 'note', notes: 'Original' });
    const request = http.expectOne('/api/activities');
    const submission = request.request.body;
    request.flush({}, { status: 409, statusText: 'Conflict' });
    http.expectOne(`/api/activities/${submission.id}`).flush({ ...submission, notes: 'Different' });
    expect(facade.saveState().error?.code).toBe('conflict');
    expect(facade.history().data).toEqual([]);
  });
  it('validates before writing and applies a confirmed save', () => {
    select();
    facade.saveActivity({ type: 'note', notes: ' ' });
    expect(facade.saveState().error?.code).toBe('validation');
    http.expectNone('/api/activities');
    facade.saveActivity({ type: 'note', notes: 'Follow-up' });
    const req = http.expectOne('/api/activities');
    const saved = {
      ...req.request.body,
      createdAt: '2026-11-30T09:00:00Z',
      salespersonName: 'Demo Salesperson',
    };
    req.flush(saved);
    expect(facade.saveState().data).toEqual(saved);
    expect(facade.history().data).toEqual([saved]);
  });
  it('does not lose a confirmed save when an older history response arrives late', () => {
    http.expectOne(isList).flush([]);
    facade.selectLead('lead-1');
    http.expectOne('/api/leads/lead-1').flush(lead);
    const history = http.expectOne((req) => req.url === '/api/activities');
    facade.saveActivity({ type: 'note', notes: 'Saved while loading' });
    const write = http.expectOne('/api/activities');
    const saved = {
      ...write.request.body,
      createdAt: '2026-11-30T09:00:00Z',
      salespersonName: 'Demo Salesperson',
    };
    write.flush(saved);
    history.flush([]);
    expect(facade.history().data).toEqual([saved]);
  });

  it('cancels writes on selection change without adding activities to another lead', () => {
    select();
    facade.saveActivity({ type: 'note', notes: 'Follow-up' });
    const write = http.expectOne('/api/activities');
    facade.selectLead('lead-2');
    expect(write.cancelled).toBe(true);
    http.expectOne('/api/leads/lead-2').flush({ ...lead, id: 'lead-2' });
    http.expectOne((req) => req.url === '/api/activities').flush([]);
    expect(facade.history().data).toEqual([]);
    expect(facade.saveState().status).toBe('idle');
  });

  it('cancels a scheduled search on destruction', async () => {
    vi.useFakeTimers();
    http.expectOne(isList).flush([]);
    facade.search('Alex');
    TestBed.resetTestingModule();
    await vi.advanceTimersByTimeAsync(300);
    http.expectNone(isList);
  });

  it('cancels pending reads on destruction', () => {
    const req = http.expectOne(isList);
    TestBed.resetTestingModule();
    expect(req.cancelled).toBe(true);
  });
});
