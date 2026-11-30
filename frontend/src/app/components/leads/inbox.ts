import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { LeadsFacade } from '../../../+state/leads/leads.facade';

@Component({
  selector: 'app-inbox',
  imports: [DatePipe],
  providers: [LeadsFacade],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './inbox.html',
  styleUrl: './inbox.scss',
})
export class Inbox {
  private readonly facade = inject(LeadsFacade);
  readonly leads = this.facade.leads;
  readonly loading = this.facade.loading;
  readonly error = this.facade.error;
  load() {
    this.facade.reload();
  }
}
