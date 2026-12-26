export type AssistantActionKind = 'create_task' | 'record_expense' | 'schedule_meeting' | 'add_customer' | 'request_time_off';
export interface AssistantAction {
  kind: AssistantActionKind;
  title: string;
  summary: { label: string; value: string }[];
  body: Record<string, unknown>;
}

/** The browser saves a confirmed action through the same routes as the regular forms. */
export const assistantActionRoutes: Record<AssistantActionKind, { url: string; href: string }> = {
  create_task: { url: '/api/tasks', href: '/dashboard' },
  record_expense: { url: '/api/expenses', href: '/accounts' },
  schedule_meeting: { url: '/api/meetings', href: '/meetings' },
  add_customer: { url: '/api/customers', href: '/crm' },
  request_time_off: { url: '/api/leaves', href: '/hr?tab=leave' }
};
export type AssistantEvent = { type: 'text'; text: string } | { type: 'activity'; label: string } | { type: 'action'; action: AssistantAction } | { type: 'error'; message: string } | { type: 'done' };
export interface AssistantStatus {
  enabled: boolean;
  online: boolean;
  ready: boolean;
  model: string;
  url?: string;
  models?: { name: string; size: number }[];
}
export interface BriefItem {
  key: string;
  tone: 'urgent' | 'soon' | 'info';
  title: string;
  detail: string;
  href: string;
}
