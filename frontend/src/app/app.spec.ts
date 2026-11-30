import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Event, NavigationEnd, NavigationStart, provideRouter, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { App } from './app';

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let events: Subject<Event>;
  let heading: HTMLHeadingElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([])],
    }).compileComponents();
    events = new Subject<Event>();
    vi.spyOn(TestBed.inject(Router), 'events', 'get').mockReturnValue(events.asObservable());
    fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    heading = document.createElement('h1');
    heading.textContent = 'Test route heading';
    fixture.nativeElement.querySelector('main').appendChild(heading);
  });

  afterEach(() => {
    fixture.destroy();
    events.complete();
    vi.restoreAllMocks();
  });

  function navigate(url: string, redirectedUrl = url) {
    events.next(new NavigationEnd(1, url, redirectedUrl));
    fixture.detectChanges();
    TestBed.tick();
  }

  it('renders the workspace shell and accessible skip target', () => {
    expect(fixture.nativeElement.querySelector('header').textContent).toContain('Sales workspace');
    expect(fixture.nativeElement.querySelector('router-outlet')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('a[href="#main-content"]').textContent).toContain(
      'Skip to main content',
    );
    expect(fixture.nativeElement.querySelector('main').getAttribute('tabindex')).toBe('-1');
  });

  it('leaves focus unchanged for the initial navigation and incomplete navigation events', () => {
    const focus = vi.spyOn(heading, 'focus');
    events.next(new NavigationStart(1, '/leads'));
    fixture.detectChanges();
    TestBed.tick();
    navigate('/leads');
    expect(focus).not.toHaveBeenCalled();
  });

  it('focuses the new route heading after rendering and makes it programmatically focusable', () => {
    const focus = vi.spyOn(heading, 'focus');
    navigate('/leads');
    events.next(new NavigationEnd(2, '/leads/lead-1', '/leads/lead-1'));
    expect(focus).not.toHaveBeenCalled();
    fixture.detectChanges();
    TestBed.tick();
    expect(focus).toHaveBeenCalledOnce();
    expect(heading.tabIndex).toBe(-1);
    expect(document.activeElement).toBe(heading);
  });

  it('does not steal focus for query or fragment changes on the same route', () => {
    const focus = vi.spyOn(heading, 'focus');
    navigate('/leads');
    navigate('/leads?q=Alex&page=2');
    navigate('/leads#main-content');
    navigate('/leads?q=Sam#main-content');
    expect(focus).not.toHaveBeenCalled();
  });

  it('compares the resolved URL after redirects', () => {
    const focus = vi.spyOn(heading, 'focus');
    navigate('/', '/leads');
    navigate('/leads?q=Alex');
    expect(focus).not.toHaveBeenCalled();
    navigate('/customer-alias', '/leads/lead-1');
    expect(focus).toHaveBeenCalledOnce();
  });

  it('handles a route without a heading without disturbing another focused element', () => {
    navigate('/leads');
    heading.remove();
    const link = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    link.focus();
    expect(() => navigate('/empty')).not.toThrow();
    expect(document.activeElement).toBe(link);
  });

  it('unsubscribes from router events when destroyed', () => {
    const focus = vi.spyOn(heading, 'focus');
    navigate('/leads');
    fixture.destroy();
    expect(() => events.next(new NavigationEnd(2, '/leads/lead-1', '/leads/lead-1'))).not.toThrow();
    TestBed.tick();
    expect(focus).not.toHaveBeenCalled();
  });
});
