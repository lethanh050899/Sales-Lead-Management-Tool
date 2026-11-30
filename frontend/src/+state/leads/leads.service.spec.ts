import { provideHttpClient, HttpErrorResponse } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { Lead } from '../../+core/model/lead';
import { LeadsService } from './leads.service';

describe('LeadsService', () => {
  let service: LeadsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(LeadsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('requests the first page of newest leads and returns the response', () => {
    const leads: Lead[] = [
      {
        id: 'lead-1',
        customerName: 'Alex Morgan',
        email: 'alex@example.com',
        phone: '123',
        vehicleInterest: 'Corolla',
        message: 'Test drive please',
        source: 'Website',
        status: 'new',
        receivedAt: '2026-11-30T03:00:00Z',
      },
    ];
    const next = vi.fn();
    service.list().subscribe(next);

    const request = http.expectOne((req) => req.url === '/api/leads');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('_sort')).toBe('receivedAt');
    expect(request.request.params.get('_order')).toBe('desc');
    expect(request.request.params.get('_page')).toBe('1');
    expect(request.request.params.get('_limit')).toBe('20');
    request.flush(leads);
    expect(next).toHaveBeenCalledExactlyOnceWith(leads);
  });

  it('returns an empty list when no leads exist', () => {
    const next = vi.fn();
    service.list().subscribe(next);
    http.expectOne((req) => req.url === '/api/leads').flush([]);
    expect(next).toHaveBeenCalledExactlyOnceWith([]);
  });

  it('propagates HTTP errors to the caller', () => {
    const error = vi.fn();
    const next = vi.fn();
    service.list().subscribe({ next, error });
    http
      .expectOne((req) => req.url === '/api/leads')
      .flush({ message: 'Unavailable' }, { status: 503, statusText: 'Service Unavailable' });
    expect(next).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledExactlyOnceWith(expect.any(HttpErrorResponse));
    expect(error.mock.calls[0][0].status).toBe(503);
  });

  it('propagates network failures to the caller', () => {
    const error = vi.fn();
    service.list().subscribe({ error });
    http.expectOne((req) => req.url === '/api/leads').error(new ProgressEvent('error'));
    expect(error).toHaveBeenCalledExactlyOnceWith(expect.any(HttpErrorResponse));
    expect(error.mock.calls[0][0].status).toBe(0);
  });
});
