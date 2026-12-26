import type { ReactNode } from 'react';
export type Task = {
  id: number;
  title: string;
  description: string;
  action_type: 'STUDY' | 'CASE' | 'SMS' | 'CALL' | 'MAIL' | 'MEETING' | 'REMINDER' | 'DOC_SHARE' | 'PAYMENT';
  recipient?: string;
  priority: 'GREEN' | 'ORANGE' | 'RED';
  status: 'DONE' | 'WIP' | 'PENDING' | 'DUE';
  assigned_to: number | null;
  assignee_name?: string;
  assignee_color?: string;
  task_date: string;
  deadline?: string;
  is_archived?: number;
  notify_email?: number;
  reminder_days?: number | null;
  reminder_hours?: number | null;
  reminder_minutes?: number | null;
};
export type Member = {
  id: number;
  name: string;
  avatar_color: string;
  role: string;
};
export type ActionMeta = {
  icon: React.ReactNode;
  label: string;
};
