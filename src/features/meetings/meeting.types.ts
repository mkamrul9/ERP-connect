export interface Meeting {
  id: string;
  title: string;
  contact_name?: string;
  scheduled_at: string;
  notify_email?: number;
  reminder_days?: number | null;
  reminder_hours?: number | null;
  reminder_minutes?: number | null;
}
export type MeetingForm = {
  title: string;
  contact_name: string;
  scheduled_at: string;
  reminder_days: string;
  reminder_hours: string;
  reminder_minutes: string;
};
