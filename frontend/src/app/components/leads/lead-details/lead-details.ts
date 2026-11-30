import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { inboxQueryParams, readInboxQuery } from '../inbox-query';

@Component({
  selector: 'app-lead-details',
  imports: [RouterLink],
  templateUrl: './lead-details.html',
  styleUrl: './lead-details.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeadDetails {
  private readonly route = inject(ActivatedRoute);
  readonly leadId = toSignal(this.route.paramMap.pipe(map((params) => params.get('leadId'))));
  readonly inboxParams = toSignal(
    this.route.queryParamMap.pipe(map((params) => inboxQueryParams(readInboxQuery(params)))),
  );
}
