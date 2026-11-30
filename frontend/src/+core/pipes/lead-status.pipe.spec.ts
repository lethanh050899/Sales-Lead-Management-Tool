import { LeadStatusClassPipe, LeadStatusLabelPipe } from './lead-status.pipe';

describe('Lead status presentation pipes', () => {
  const label = new LeadStatusLabelPipe();
  const classes = new LeadStatusClassPipe();

  it.each([
    ['new', 'New', 'bg-blue-50 text-blue-800'],
    ['contacted', 'Contacted', 'bg-amber-50 text-amber-800'],
    ['qualified', 'Qualified', 'bg-emerald-50 text-emerald-800'],
  ])('formats %s for display with a distinct badge color', (status, display, colors) => {
    expect(label.transform(status)).toBe(display);
    expect(classes.transform(status)).toBe(colors);
    expect(status).toBe(status.toLowerCase());
  });

  it('preserves unknown labels and uses a neutral badge', () => {
    expect(label.transform('archived')).toBe('archived');
    expect(classes.transform('archived')).toBe('bg-slate-100 text-slate-700');
  });
});
