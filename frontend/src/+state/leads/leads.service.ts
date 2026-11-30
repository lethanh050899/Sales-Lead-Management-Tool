import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

import type { Lead } from '../../+core/model/lead';

@Injectable({ providedIn: 'root' })
export class LeadsService {
  private readonly http = inject(HttpClient);
  list() {
    return this.http.get<Lead[]>('/api/leads', {
      params: { _sort: 'receivedAt', _order: 'desc', _page: 1, _limit: 20 },
    });
  }
}
