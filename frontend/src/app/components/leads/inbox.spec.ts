import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject } from 'rxjs';
import type { LeadPage } from '../../../+state/leads/leads.models';
import { LeadsService } from '../../../+state/leads/leads.service';
import { routes } from '../../app.routes';
import { Inbox } from './inbox';

const lead = {
  id: 'lead-1',
  customerName: 'Alex Morgan',
  email: 'alex@example.com',
  phone: '123',
  vehicleInterest: 'Corolla',
  message: 'Test drive please',
  source: 'Website',
  status: 'new',
  receivedAt: '2026-11-30T03:00:00Z',
};

describe('Inbox', () => {
  let response: Subject<LeadPage>;
  let api: {
    list: ReturnType<typeof vi.fn>;
    detail: ReturnType<typeof vi.fn>;
    activities: ReturnType<typeof vi.fn>;
  };
  let harness: RouterTestingHarness;
  let router: Router;
  const element = () => harness.routeNativeElement!;
  function flush(items = [lead], total = items.length) {
    response.next({ items, total });
    harness.detectChanges();
  }
  const button = (text: string) =>
    Array.from(element().querySelectorAll('button')).find(
      (item) => item.textContent?.trim() === text,
    )!;
  beforeEach(async () => {
    api = {
      detail: vi.fn(() => of(lead)),
      activities: vi.fn(() => of([])),
      list: vi.fn(() => {
        response = new Subject<LeadPage>();
        return response.asObservable();
      }),
    };
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), { provide: LeadsService, useValue: api }],
    });
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create('/leads');
  });
  afterEach(() => vi.useRealTimers());

  it('starts with one request whose page size matches the displayed default', () => {
    expect(api.list).toHaveBeenCalledExactlyOnceWith({
      search: '',
      status: '',
      page: 1,
      pageSize: 10,
    });
    expect((element().querySelector('#page-size') as HTMLSelectElement).value).toBe('10');
    flush();
  });

  it('initializes saved page size before making the first request', async () => {
    await router.navigateByUrl('/leads/lead-1');
    api.list.mockClear();
    await router.navigateByUrl('/leads?pageSize=50');
    harness.detectChanges();
    expect(api.list).toHaveBeenCalledExactlyOnceWith({
      search: '',
      status: '',
      page: 1,
      pageSize: 50,
    });
    flush();
    expect((element().querySelector('#page-size') as HTMLSelectElement).value).toBe('50');
  });

  it('shows loading, then customer, vehicle, status, source and received time', () => {
    expect(element().textContent).toContain('Loading leads');
    expect(element().querySelector('[aria-busy="true"]')).toBeTruthy();
    flush();
    const card = element().querySelector('article')!;
    for (const text of ['Alex Morgan', 'Corolla', 'New', 'Website'])
      expect(card.textContent).toContain(text);
    expect(card.querySelector('time')?.getAttribute('datetime')).toBe(lead.receivedAt);
    expect(element().textContent).toContain('Newest received first');
    expect(button('Previous').disabled).toBe(true);
    expect(button('Next').disabled).toBe(true);
  });
  it('distinguishes empty inbox from filtered no matches and allows clearing filters', async () => {
    flush([]);
    expect(element().textContent).toContain('No incoming leads.');
    await router.navigateByUrl('/leads?status=qualified');
    flush([]);
    expect(element().textContent).toContain('No leads match your search or filters.');
    button('Clear search and filters').click();
    await harness.fixture.whenStable();
    flush([]);
    expect(router.url).not.toContain('status=');
    expect(element().textContent).toContain('No incoming leads.');
  });
  it('restores query parameters and resets page when status or page size changes', async () => {
    await router.navigateByUrl('/leads?q=Alex&status=new&page=3&pageSize=10');
    await new Promise((resolve) => setTimeout(resolve, 310));
    flush([lead], 31);
    expect((element().querySelector('#lead-search') as HTMLInputElement).value).toBe('Alex');
    expect((element().querySelector('#lead-status') as HTMLSelectElement).value).toBe('new');
    expect(element().textContent).toContain('Page 3 of 4');
    const status = element().querySelector('#lead-status') as HTMLSelectElement;
    status.value = 'contacted';
    status.dispatchEvent(new Event('change'));
    await harness.fixture.whenStable();
    expect(api.list).toHaveBeenLastCalledWith({
      search: 'Alex',
      status: 'contacted',
      page: 1,
      pageSize: 10,
    });
    flush([lead], 31);
    const size = element().querySelector('#page-size') as HTMLSelectElement;
    size.value = '50';
    size.dispatchEvent(new Event('change'));
    await harness.fixture.whenStable();
    expect(api.list).toHaveBeenLastCalledWith({
      search: 'Alex',
      status: 'contacted',
      page: 1,
      pageSize: 50,
    });
    flush();
  });
  it('debounces search input and resets the page', async () => {
    flush();
    vi.useFakeTimers();
    const search = element().querySelector('#lead-search') as HTMLInputElement;
    search.value = 'Alex';
    search.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(0);
    const before = api.list.mock.calls.length;
    await vi.advanceTimersByTimeAsync(299);
    expect(api.list).toHaveBeenCalledTimes(before);
    await vi.advanceTimersByTimeAsync(1);
    expect(api.list).toHaveBeenLastCalledWith({
      search: 'Alex',
      status: '',
      page: 1,
      pageSize: 10,
    });
    flush();
  });
  it('pages through results and disables next at the final page', async () => {
    flush([lead], 11);
    button('Next').click();
    await harness.fixture.whenStable();
    expect(api.list).toHaveBeenLastCalledWith({ search: '', status: '', page: 2, pageSize: 10 });
    flush([lead], 11);
    expect(button('Next').disabled).toBe(true);
    expect(button('Previous').disabled).toBe(false);
    button('Previous').click();
    await harness.fixture.whenStable();
    expect(api.list.mock.lastCall?.[0].page).toBe(1);
    flush();
  });
  it('recovers from an out-of-range page', async () => {
    await router.navigateByUrl('/leads?page=99');
    flush([], 4);
    expect(element().textContent).toContain('No leads on this page.');
    button('Return to first page').click();
    await harness.fixture.whenStable();
    expect(api.list.mock.lastCall?.[0].page).toBe(1);
    flush();
  });
  it('normalizes invalid URL parameters to safe query defaults', async () => {
    await router.navigateByUrl('/leads?page=-1&pageSize=1000&status=invalid');
    const component = harness.routeDebugElement!.componentInstance as Inbox;
    expect(component.query()).toEqual({ search: '', status: '', page: 1, pageSize: 10 });
    flush();
  });
  it('offers retry after a read failure without losing filters', async () => {
    await router.navigateByUrl('/leads?status=new');
    response.error({
      code: 'network',
      status: 0,
      message: 'Unable to reach the API.',
      retryable: true,
    });
    harness.detectChanges();
    expect(element().querySelector('[role="alert"]')?.textContent).toContain('Unable to reach');
    button('Try again').click();
    harness.detectChanges();
    expect(api.list.mock.lastCall?.[0].status).toBe('new');
    expect(element().textContent).toContain('Loading leads');
    flush();
    expect(element().querySelector('[role="alert"]')).toBeNull();
  });
  it('opens the selected details route and returns to the same inbox query', async () => {
    await router.navigateByUrl('/leads?q=Alex&status=new&page=2&pageSize=10');
    await new Promise((resolve) => setTimeout(resolve, 310));
    flush([lead], 11);
    const link = element().querySelector('article a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toContain('/leads/lead-1?');
    link.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(router.url).toContain('/leads/lead-1?');
    expect(element().textContent).toContain('Lead reference: lead-1');
    (element().querySelector('a') as HTMLAnchorElement).click();
    await harness.fixture.whenStable();
    flush([lead], 11);
    expect(api.list).toHaveBeenLastCalledWith({
      search: 'Alex',
      status: 'new',
      page: 2,
      pageSize: 10,
    });
    expect(element().textContent).toContain('Page 2 of 2');
  });
});
