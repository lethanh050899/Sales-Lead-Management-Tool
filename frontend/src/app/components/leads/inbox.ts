import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LeadsFacade, LOAD_INBOX_ON_INIT } from '../../../+state/leads/leads.facade';
import type { LeadQuery } from '../../../+state/leads/leads.models';
import { inboxQueryParams, LEAD_STATUSES, PAGE_SIZES, readInboxQuery } from './inbox-query';
import { LeadStatusLabelPipe, LeadStatusClassPipe } from '../../../+core/pipes/lead-status.pipe';

@Component({
  selector: 'app-inbox',
  imports: [DatePipe, RouterLink, LeadStatusLabelPipe, LeadStatusClassPipe],
  providers: [LeadsFacade, { provide: LOAD_INBOX_ON_INIT, useValue: false }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './inbox.html',
  styleUrl: './inbox.scss',
})
export class Inbox implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly facade = inject(LeadsFacade);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly query = this.facade.query;
  readonly state = this.facade.list;
  readonly statuses = LEAD_STATUSES;
  readonly pageSizes = PAGE_SIZES;
  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.state().data.total / this.query().pageSize)),
  );
  readonly hasFilters = computed(() => !!(this.query().search || this.query().status));
  readonly linkParams = computed(() => inboxQueryParams(this.query()));
  readonly leads = this.facade.leads;
  readonly loading = this.facade.loading;
  readonly error = this.facade.error;

  ngOnInit(): void {
    let initial = true;
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const query = readInboxQuery(params);
      const searchChanged = !initial && query.search !== this.query().search;
      if (initial || JSON.stringify(query) !== JSON.stringify(this.query())) {
        this.facade.setQuery(query, searchChanged);
      }
      initial = false;
    });
  }

  update(patch: Partial<LeadQuery>, replaceUrl = false) {
    const query = { ...this.query(), ...patch };
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: inboxQueryParams(query),
      replaceUrl,
    });
  }

  clearFilters() {
    this.update({ search: '', status: '', page: 1 });
  }

  load() {
    this.facade.reload();
  }
}
