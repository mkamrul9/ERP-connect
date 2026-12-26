export interface Credential {
  id: string;
  name: string;
  cred_type?: string;
  url?: string;
  username?: string;
  expiry_date?: string;
  last_changed_date?: string;
  notify_email?: number;
  reminder_days?: number | null;
  reminder_hours?: number | null;
  reminder_minutes?: number | null;
}
export type CredentialForm = {
  name: string;
  username: string;
  url: string;
  expiry_date: string;
  last_changed_date: string;
  reminder_days: string;
  reminder_hours: string;
  reminder_minutes: string;
};
