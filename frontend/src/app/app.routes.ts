import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'leads/:leadId',
    loadComponent: () =>
      import('./components/leads/lead-details/lead-details').then((m) => m.LeadDetails),
  },
  { path: 'leads', loadComponent: () => import('./components/leads/inbox').then((m) => m.Inbox) },
  { path: '', pathMatch: 'full', redirectTo: 'leads' },
  { path: '**', redirectTo: 'leads' },
];
