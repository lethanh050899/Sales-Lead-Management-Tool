import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: 'leads', loadComponent: () => import('./components/leads/inbox').then((m) => m.Inbox) },
  { path: '', pathMatch: 'full', redirectTo: 'leads' },
  { path: '**', redirectTo: 'leads' },
];
