/** Triggers and actions offered in the rule editor and understood by the engine. */
export const workflowTriggers = {
  TASK_CREATED: 'A task is created',
  LEAVE_REQUESTED: 'Time off is requested',
  NEW_EXPENSE: 'An expense is recorded',
  TENDER_WON: 'A tender is won',
  CUSTOMER_ADDED: 'A customer is added',
  INVOICE_PAID: 'An invoice is fully paid'
} as const;
export const workflowActions = {
  NOTIFY_ADMINS: 'Notify administrators',
  CREATE_TASK: 'Create a follow-up task',
  SEND_EMAIL: 'Email administrators',
  LOG_EVENT: 'Record it in the activity log'
} as const;
export type WorkflowTrigger = keyof typeof workflowTriggers;
export type WorkflowAction = keyof typeof workflowActions;
