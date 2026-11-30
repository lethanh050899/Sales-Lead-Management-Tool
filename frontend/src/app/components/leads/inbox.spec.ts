import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import type { LeadPage } from '../../../+state/leads/leads.models';
import { LeadsService } from '../../../+state/leads/leads.service';
import { Inbox } from './inbox';

describe('Inbox', () => {
  let response: Subject<LeadPage>;
  let api: { list: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    response = new Subject<LeadPage>();
    api = { list: vi.fn(() => response.asObservable()) };
    await TestBed.configureTestingModule({
      imports: [Inbox],
      providers: [{ provide: LeadsService, useValue: api }],
    }).compileComponents();
  });

  it('shows loading then renders returned leads', () => {
    const fixture = TestBed.createComponent(Inbox);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="status"]')).toBeTruthy();
    response.next({
      items: [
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
      ],
      total: 1,
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="status"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('article').textContent).toContain('Alex Morgan');
    expect(fixture.nativeElement.textContent).not.toContain('No incoming leads.');
  });

  it('shows an empty state after a successful empty response', () => {
    const fixture = TestBed.createComponent(Inbox);
    response.next({ items: [], total: 0 });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No incoming leads.');
  });

  it('retains a recovery action after failure and reloads on retry', () => {
    const fixture = TestBed.createComponent(Inbox);
    response.error({
      code: 'network',
      status: 0,
      message: 'Unable to load leads',
      retryable: true,
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'Unable to load leads',
    );
    response = new Subject<LeadPage>();
    fixture.nativeElement.querySelector('button').click();
    fixture.detectChanges();
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="status"]')).toBeTruthy();
    response.next({ items: [], total: 0 });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No incoming leads.');
  });
});
