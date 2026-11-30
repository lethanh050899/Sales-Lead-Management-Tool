import { Pipe, PipeTransform } from '@angular/core';

const STATUSES: Record<string, { label: string; classes: string }> = {
  new: { label: 'New', classes: 'bg-blue-50 text-blue-800' },
  contacted: { label: 'Contacted', classes: 'bg-amber-50 text-amber-800' },
  qualified: { label: 'Qualified', classes: 'bg-emerald-50 text-emerald-800' },
};

@Pipe({ name: 'leadStatusLabel', standalone: true, pure: true })
export class LeadStatusLabelPipe implements PipeTransform {
  transform(status: string): string {
    return Object.hasOwn(STATUSES, status) ? STATUSES[status].label : status;
  }
}

@Pipe({ name: 'leadStatusClass', standalone: true, pure: true })
export class LeadStatusClassPipe implements PipeTransform {
  transform(status: string): string {
    return Object.hasOwn(STATUSES, status)
      ? STATUSES[status].classes
      : 'bg-slate-100 text-slate-700';
  }
}
