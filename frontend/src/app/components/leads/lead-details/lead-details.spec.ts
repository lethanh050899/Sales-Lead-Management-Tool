import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { API_CONFIG } from '../../../../+core/api/api-config';
import { LeadDetails } from './lead-details';

const lead = {
  id: 'lead-2',
  customerName: 'Sam Rivera',
  email: 'sam@example.com',
  phone: '+1 202 555 0102',
  vehicleInterest: '2026 Honda CR-V',
  message: 'Please send financing options.\nThank you.',
  source: 'Website',
  status: 'contacted',
  receivedAt: '2026-11-29T08:00:00Z',
};
const activity = {
  id: 'activity-b',
  leadId: 'lead-2',
  type: 'call',
  notes: 'Called customer',
  createdAt: '2026-11-29T09:00:00Z',
  salespersonName: 'Demo Salesperson',
};

describe('LeadDetails', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  const element = () => harness.routeNativeElement!;
  const historyRequest = () => http.expectOne((req) => req.url === '/api/activities');
  const fail = (status: number) => ({ status, statusText: 'Error' });
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'leads/:leadId', component: LeadDetails }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: API_CONFIG,
          useValue: { baseUrl: '/api', readRetryCount: 0, readRetryDelayMs: 0 },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    http.verify({ ignoreCancelled: true });
  });
  async function open() {
    harness = await RouterTestingHarness.create(
      '/leads/lead-2?q=Sam&status=contacted&page=2&pageSize=10',
    );
  }

  it('loads a direct details URL and shows every lead field with a preserved back link', async () => {
    await open();
    expect(element().textContent).toContain('Loading lead details');
    http.expectNone((req) => req.url === '/api/leads');
    http.expectOne('/api/leads/lead-2').flush(lead);
    historyRequest().flush([activity]);
    harness.detectChanges();
    for (const value of [
      'Sam Rivera',
      'sam@example.com',
      '+1 202 555 0102',
      '2026 Honda CR-V',
      'Please send financing options.',
      'Website',
      'Contacted',
      'Lead reference: lead-2',
    ])
      expect(element().textContent).toContain(value);
    expect(element().querySelector('a[href="mailto:sam@example.com"]')).toBeTruthy();
    expect(element().querySelector('a[href="tel:+1 202 555 0102"]')).toBeTruthy();
    expect(element().querySelector('time')?.getAttribute('datetime')).toBe(lead.receivedAt);
    expect(element().querySelector('a')?.getAttribute('href')).toBe(
      '/leads?q=Sam&status=contacted&page=2&pageSize=10',
    );
    const timeline = element().querySelector('ol')!;
    for (const text of ['Call', 'Called customer', 'Demo Salesperson'])
      expect(timeline.textContent).toContain(text);
    expect(timeline.querySelector('time')?.getAttribute('datetime')).toBe(activity.createdAt);
  });
  it('renders oldest first with ID tie-breaking and excludes other leads', async () => {
    await open();
    http.expectOne('/api/leads/lead-2').flush(lead);
    const request = historyRequest();
    expect(request.request.params.get('leadId')).toBe('lead-2');
    expect(request.request.params.get('_sort')).toBe('createdAt,id');
    request.flush([
      { ...activity, id: 'activity-z', createdAt: '2026-11-30T09:00:00Z' },
      activity,
      { ...activity, id: 'activity-a' },
      { ...activity, id: 'other-lead', leadId: 'lead-1', notes: 'Must not appear' },
    ]);
    harness.detectChanges();
    expect(
      Array.from(element().querySelectorAll('ol li')).map((item) =>
        item.getAttribute('data-activity-id'),
      ),
    ).toEqual(['activity-a', 'activity-b', 'activity-z']);
    expect(element().textContent).not.toContain('Must not appear');
  });
  it('shows timeline loading independently then an empty history state', async () => {
    await open();
    http.expectOne('/api/leads/lead-2').flush(lead);
    harness.detectChanges();
    expect(element().textContent).toContain('Loading activity history');
    expect(element().querySelector('[aria-busy="true"]')).toBeTruthy();
    historyRequest().flush([]);
    harness.detectChanges();
    expect(element().textContent).toContain('No follow-up activities yet.');
    expect(element().querySelector('ol')).toBeNull();
  });
  it('shows unknown-lead recovery without displaying orphaned activities', async () => {
    await open();
    http.expectOne('/api/leads/lead-2').flush({}, fail(404));
    historyRequest().flush([activity]);
    harness.detectChanges();
    expect(element().querySelector('[role="alert"]')?.textContent).toBe('Lead not found');
    expect(element().querySelector('a')?.textContent).toContain('Back to lead inbox');
    expect(element().querySelector('ol')).toBeNull();
  });
  it('recovers from a lead read error', async () => {
    await open();
    http.expectOne('/api/leads/lead-2').flush({}, fail(503));
    historyRequest().flush([]);
    harness.detectChanges();
    expect(element().querySelector('[role="alert"]')).toBeTruthy();
    (element().querySelector('button') as HTMLButtonElement).click();
    http.expectOne('/api/leads/lead-2').flush(lead);
    historyRequest().flush([]);
    harness.detectChanges();
    expect(element().textContent).toContain('Sam Rivera');
    expect(element().querySelector('[role="alert"]')).toBeNull();
  });
  it('preserves lead information when history fails and offers retry', async () => {
    await open();
    http.expectOne('/api/leads/lead-2').flush(lead);
    historyRequest().flush({}, fail(503));
    harness.detectChanges();
    expect(element().textContent).toContain('Sam Rivera');
    expect(element().querySelector('[role="alert"]')).toBeTruthy();
    const notes = element().querySelector('textarea')!;
    notes.value = 'Keep this draft';
    notes.dispatchEvent(new Event('input'));
    const retry = Array.from(element().querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Retry activity history'),
    )!;
    retry.click();
    http.expectNone('/api/leads/lead-2');
    historyRequest().flush([activity]);
    harness.detectChanges();
    expect(element().querySelector('ol')?.textContent).toContain('Called customer');
    expect(element().querySelector('textarea')?.value).toBe('Keep this draft');
  });
  it('reloads from the API when recreated at the same URL, as on page refresh', async () => {
    await open();
    http.expectOne('/api/leads/lead-2').flush(lead);
    historyRequest().flush([activity]);
    harness.fixture.destroy();
    http.verify();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'leads/:leadId', component: LeadDetails }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: API_CONFIG,
          useValue: { baseUrl: '/api', readRetryCount: 0, readRetryDelayMs: 0 },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    await open();
    http.expectOne('/api/leads/lead-2').flush(lead);
    historyRequest().flush([activity]);
    harness.detectChanges();
    expect(element().textContent).toContain('Sam Rivera');
    expect(element().querySelector('ol')?.textContent).toContain('Called customer');
  });
  it('logs a follow-up into the timeline without reloading and reads it again after navigation', async () => {
    await open();
    http.expectOne('/api/leads/lead-2').flush(lead);
    historyRequest().flush([]);
    harness.detectChanges();
    const select = element().querySelector('select')!;
    select.value = 'call';
    select.dispatchEvent(new Event('change'));
    const notes = element().querySelector('textarea')!;
    notes.value = 'Booked a test drive';
    notes.dispatchEvent(new Event('input'));
    element()
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    harness.detectChanges();
    const write = http.expectOne('/api/activities');
    const saved = {
      ...write.request.body,
      createdAt: '2026-11-30T09:00:00Z',
      salespersonName: 'Demo Salesperson',
    };
    write.flush(saved);
    harness.detectChanges();
    http.expectNone('/api/leads/lead-2');
    expect(element().querySelector('ol')?.textContent).toContain('Booked a test drive');
    expect(element().querySelector('textarea')?.value).toBe('');
    await harness.navigateByUrl('/leads/lead-3');
    http.expectOne('/api/leads/lead-3').flush({ ...lead, id: 'lead-3' });
    historyRequest().flush([]);
    await harness.navigateByUrl('/leads/lead-2');
    http.expectOne('/api/leads/lead-2').flush(lead);
    historyRequest().flush([saved]);
    harness.detectChanges();
    expect(element().querySelectorAll('ol li').length).toBe(1);
    expect(element().querySelector('ol')?.textContent).toContain('Booked a test drive');
  });

  it('cancels stale route requests and never shows the previous lead history', async () => {
    await open();
    const oldDetail = http.expectOne('/api/leads/lead-2');
    const oldHistory = historyRequest();
    await harness.navigateByUrl('/leads/lead-3');
    expect(oldDetail.cancelled).toBe(true);
    expect(oldHistory.cancelled).toBe(true);
    http
      .expectOne('/api/leads/lead-3')
      .flush({ ...lead, id: 'lead-3', customerName: 'Jamie Chen' });
    historyRequest().flush([]);
    harness.detectChanges();
    expect(element().textContent).toContain('Jamie Chen');
    expect(element().textContent).not.toContain('Sam Rivera');
    expect(element().textContent).toContain('No follow-up activities yet.');
  });
});
