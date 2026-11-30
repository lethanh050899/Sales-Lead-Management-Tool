import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import type { Lead } from '../../../+core/model/lead';
import { LeadsService } from '../../../+state/leads/leads.service';
import { Inbox } from './inbox';

describe('Inbox', () => {
  let response: Subject<Lead[]>;
  let api: { list: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    response = new Subject<Lead[]>();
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
    response.next([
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
    ]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="status"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('article').textContent).toContain('Alex Morgan');
    expect(fixture.nativeElement.textContent).not.toContain('No incoming leads.');
  });

  it('shows an empty state after a successful empty response', () => {
    const fixture = TestBed.createComponent(Inbox);
    response.next([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No incoming leads.');
  });

  it('retains a recovery action after failure and reloads on retry', () => {
    const fixture = TestBed.createComponent(Inbox);
    response.error(new Error('Offline'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'Unable to load leads',
    );
    response = new Subject<Lead[]>();
    fixture.nativeElement.querySelector('button').click();
    fixture.detectChanges();
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="status"]')).toBeTruthy();
    response.next([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No incoming leads.');
  });
});
