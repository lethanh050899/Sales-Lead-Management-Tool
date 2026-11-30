import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DatePipe, TitleCasePipe } from '@angular/common';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { distinctUntilChanged, map } from 'rxjs';
import { LeadsFacade, LOAD_INBOX_ON_INIT } from '../../../../+state/leads/leads.facade';
import { inboxQueryParams, readInboxQuery } from '../inbox-query';
import { LeadStatusLabelPipe, LeadStatusClassPipe } from '../../../../+core/pipes/lead-status.pipe';
import { ActivityForm } from './activity-form/activity-form';

@Component({
  selector: 'app-lead-details',
  imports: [
    RouterLink,
    DatePipe,
    TitleCasePipe,
    LeadStatusLabelPipe,
    LeadStatusClassPipe,
    ActivityForm,
  ],
  providers: [LeadsFacade, { provide: LOAD_INBOX_ON_INIT, useValue: false }],
  templateUrl: './lead-details.html',
  styleUrl: './lead-details.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeadDetails implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly facade = inject(LeadsFacade);
  readonly leadId = this.facade.selectedId;
  readonly detail = this.facade.detail;
  readonly history = this.facade.history;
  readonly inboxParams = toSignal(
    this.route.queryParamMap.pipe(map((params) => inboxQueryParams(readInboxQuery(params)))),
  );

  ngOnInit(): void {
    this.route.paramMap
      .pipe(
        map((params) => params.get('leadId')),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((id) => {
        if (id) this.facade.selectLead(id);
      });
  }

  retry() {
    const id = this.leadId();
    if (id) this.facade.selectLead(id);
  }

  retryHistory() {
    this.facade.retryHistory();
  }
}
