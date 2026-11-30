import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import type { Lead } from '../../../+core/model/lead';
import { LeadsService } from '../../../+state/leads/leads.service';

@Component({
  selector: 'app-inbox',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './inbox.html',
  styleUrl: './inbox.scss',
})
export class Inbox {
  private readonly api = inject(LeadsService);
  readonly leads = signal<Lead[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  constructor() {
    this.load();
  }
  load() {
    this.loading.set(true);
    this.error.set('');
    this.api.list().subscribe({
      next: (leads) => {
        this.leads.set(leads);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Unable to load leads. Check that the mock API is running.');
        this.loading.set(false);
      },
    });
  }
}
