export interface Tender {
  id: string;
  title: string;
  organization?: string;
  tender_type: 'GOVT' | 'PRIVATE';
  published_date?: string;
  submission_deadline: string;
  estimated_value: number;
  status: 'UPCOMING' | 'IN_PROGRESS' | 'SUBMITTED' | 'WON' | 'LOST';
  documents_url?: string;
  notes?: string;
  notify_email?: number;
  reminder_days?: number | null;
  reminder_hours?: number | null;
  reminder_minutes?: number | null;
}
export type TenderForm = {
  title: string;
  organization: string;
  tender_type: string;
  published_date: string;
  submission_deadline: string;
  estimated_value: string;
  documents_url: string;
  notes: string;
  status: string;
  reminder_days: string;
  reminder_hours: string;
  reminder_minutes: string;
};
