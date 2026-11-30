export type ActivityType = 'call' | 'email' | 'sms' | 'visit' | 'note';

export interface ActivitySubmission {
  id: string;
  leadId: string;
  type: ActivityType;
  notes: string;
}

export interface Activity extends ActivitySubmission {
  createdAt: string;
  salespersonName: string;
}
