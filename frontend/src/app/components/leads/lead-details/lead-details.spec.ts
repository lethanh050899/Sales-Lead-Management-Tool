import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { LeadDetails } from './lead-details';

describe('LeadDetails route shell', () => {
  it('supports direct navigation and preserves the inbox query on its back link', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'leads/:leadId', component: LeadDetails }])],
    });
    const harness = await RouterTestingHarness.create(
      '/leads/lead-2?q=Sam&status=contacted&page=2&pageSize=10',
    );
    expect(harness.routeNativeElement?.textContent).toContain('Lead reference: lead-2');
    const href = harness.routeNativeElement?.querySelector('a')?.getAttribute('href');
    expect(href).toBe('/leads?q=Sam&status=contacted&page=2&pageSize=10');
  });
});
