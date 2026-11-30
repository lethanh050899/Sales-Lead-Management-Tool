import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LeadsFacade, LOAD_INBOX_ON_INIT } from '../../../../../+state/leads/leads.facade';
import { API_CONFIG } from '../../../../../+core/api/api-config';
import { ActivityForm } from './activity-form';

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

describe('ActivityForm', () => {
  let http: HttpTestingController;
  let facade: LeadsFacade;
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ActivityForm],
      providers: [
        LeadsFacade,
        { provide: LOAD_INBOX_ON_INIT, useValue: false },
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
    facade.selectLead('lead-1');
    http.expectOne('/api/leads/lead-1').flush(lead);
    http.expectOne((req) => req.url === '/api/activities').flush([]);
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    http.verify();
  });

  function setup() {
    const fixture = TestBed.createComponent(ActivityForm);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const submit = () => {
      element
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      fixture.detectChanges();
    };
    const fill = (notes = ' Called customer ', type = 'call') => {
      const select = element.querySelector('select')!;
      select.value = type;
      select.dispatchEvent(new Event('change'));
      const textarea = element.querySelector('textarea')!;
      textarea.value = notes;
      textarea.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    return { fixture, element, submit, fill };
  }
  it('identifies the salesperson and blocks missing or whitespace-only input', () => {
    const { element, submit, fill } = setup();
    expect(element.textContent).toContain('Demo Salesperson');
    submit();
    expect(element.textContent).toContain('Choose an activity type.');
    expect(element.textContent).toContain('Enter follow-up notes.');
    fill('   ');
    submit();
    expect(element.querySelector('textarea')?.getAttribute('aria-invalid')).toBe('true');
    http.expectNone('/api/activities');
  });
  it('blocks notes over the trimmed length limit', () => {
    const { element, fill, submit } = setup();
    fill('a'.repeat(2001));
    submit();
    expect(element.textContent).toContain('Notes must be 2000 characters or fewer.');
    http.expectNone('/api/activities');
  });
  it('disables duplicate submits, appends the confirmed activity and resets only on success', () => {
    const { fixture, element, fill, submit } = setup();
    fill();
    submit();
    const write = http.expectOne('/api/activities');
    expect(write.request.body).toEqual(
      expect.objectContaining({ leadId: 'lead-1', type: 'call', notes: 'Called customer' }),
    );
    expect(element.querySelector('button')?.disabled).toBe(true);
    expect(element.querySelector('textarea')?.disabled).toBe(true);
    expect(element.querySelector('textarea')?.value).toBe(' Called customer ');
    submit();
    http.expectNone('/api/activities');
    const saved = {
      ...write.request.body,
      createdAt: '2026-11-30T09:00:00Z',
      salespersonName: 'Demo Salesperson',
    };
    write.flush(saved);
    fixture.detectChanges();
    expect(facade.history().data).toEqual([saved]);
    expect(element.querySelector('textarea')?.value).toBe('');
    expect(element.querySelector('select')?.value).toBe('');
    expect(element.querySelector('button')?.disabled).toBe(false);
    expect(element.querySelector('[aria-live="polite"]')?.textContent).toContain('Activity saved');
  });
  it('retains fields after failure and retries with the same ID without duplicate history', () => {
    const { fixture, element, fill, submit } = setup();
    fill();
    submit();
    const first = http.expectOne('/api/activities');
    const payload = first.request.body;
    first.error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(element.querySelector('textarea')?.value).toBe(' Called customer ');
    expect(element.querySelector('select')?.value).toBe('call');
    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Your notes have been kept.',
    );
    submit();
    const retry = http.expectOne('/api/activities');
    expect(retry.request.body).toEqual(payload);
    retry.flush({}, { status: 409, statusText: 'Conflict' });
    const saved = {
      ...payload,
      createdAt: '2026-11-30T09:00:00Z',
      salespersonName: 'Demo Salesperson',
    };
    http.expectOne(`/api/activities/${payload.id}`).flush(saved);
    fixture.detectChanges();
    expect(facade.history().data).toEqual([saved]);
    expect(element.querySelector('textarea')?.value).toBe('');
    expect(element.textContent).toContain('Activity saved');
  });
  it('retains input when duplicate-ID reconciliation finds different saved content', () => {
    const { fixture, element, fill, submit } = setup();
    fill();
    submit();
    const write = http.expectOne('/api/activities');
    const payload = write.request.body;
    write.flush({}, { status: 409, statusText: 'Conflict' });
    http.expectOne(`/api/activities/${payload.id}`).flush({ ...payload, notes: 'Different notes' });
    fixture.detectChanges();
    expect(element.querySelector('textarea')?.value).toBe(' Called customer ');
    expect(element.querySelector('[role="alert"]')).toBeTruthy();
    expect(facade.history().data).toEqual([]);
  });
});
