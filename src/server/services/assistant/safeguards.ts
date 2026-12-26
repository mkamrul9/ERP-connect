/** Checks around the model. Small local models skip lookups and make up figures, so the app does not rely on them. */
const TOPICS: { words: RegExp; admin: string; employee?: string; page: string }[] = [
  { words: /\b(spen[dt]|spending|expenses?|costs?)\b|খরচ/i, admin: 'expense_report', page: 'Expenses' },
  { words: /\b(ow(?:e|es|ed|ing)|invoices?|unpaid|payments?|quotes?|sales|revenue)\b|বকেয়া|পাওনা/i, admin: 'list_invoices', page: 'Invoices' },
  { words: /\b(check(?:ed)?[ -]?(?:in|out)|attendance|absent|present today|came in)\b|উপস্থিত/i, admin: 'team_attendance', employee: 'my_time', page: 'People' },
  { words: /\b(leave|time[ -]off|days? off|holidays?|vacation)\b|ছুটি/i, admin: 'time_off_requests', employee: 'my_time', page: 'People' },
  { words: /\b(meetings?|calendar|appointments?)\b|মিটিং/i, admin: 'list_meetings', page: 'Meetings' },
  { words: /\b(tenders?|bids?)\b/i, admin: 'list_tenders', page: 'Tenders' },
  { words: /\b(renew(?:al|als)?|expir\w+|subscriptions?|domains?|licen[cs]es?)\b/i, admin: 'list_renewals', page: 'Access & renewals' },
  { words: /\b(assets?|laptops?|equipment|inventory|printers?|devices?)\b/i, admin: 'list_assets', page: 'Inventory' },
  { words: /\b(customers?|clients?|leads?|pipeline)\b|গ্রাহক/i, admin: 'list_customers', page: 'Customers' },
  { words: /\b(tasks?|to-?dos?|deadlines?|overdue)\b|কাজ/i, admin: 'list_tasks', employee: 'list_tasks', page: 'Tasks' },
  { words: /\b(attention|my day|urgent|priorit\w+|focus on|should i do)\b/i, admin: 'today_summary', employee: 'today_summary', page: 'Overview' }
];
export const wantsToAdd = (message: string) => /\b(add|create|record|log|schedule|book|remind|set up|note down|request|apply|i want|i need)\b|মনে করিয়ে|মনে করিয়ে/i.test(message);

/** Requests that need writing or reasoning, where the records are only the starting point. */
export const wantsWriting = (message: string) => /\b(write|draft|compose|reword|translate|explain|why|suggest|advice|advise|compare|summari[sz]e|how (?:do|can|should|could) (?:i|we)|should (?:i|we) (?!do\b))\b/i.test(message);
export const asksForRecords = (message: string) => /^\s*(?:(?:please|ok|okay|and|so|hi|hello|hey)[,\s]+)*(?:who|whose|what|which|when|where|how (?:much|many)|show|list|find|give me|tell me|any|is|are|do|does|did|have|has|my|our|total)\b/i.test(message) || /[ঀ-৿]/.test(message);

/** The lookup that answers a question, for when the model did not choose one. */
export function lookupFor(message: string, isAdmin: boolean) {
  if (wantsToAdd(message) || wantsWriting(message)) return null;
  const topic = TOPICS.find(item => item.words.test(message));
  return (isAdmin ? topic?.admin : topic?.employee) || null;
}

/** A lookup so clearly asked for that no model is needed, which makes the answer immediate. */
export function obviousLookup(message: string, isAdmin: boolean) {
  if (!asksForRecords(message) || message.length > 120) return null;
  const topics = TOPICS.slice(0, -1).filter(item => item.words.test(message));
  // Words such as "overdue" belong to tasks only when nothing else is named.
  const clear = topics.length > 1 ? topics.filter(item => item.admin !== 'list_tasks' || /\b(tasks?|to-?dos?)\b/i.test(message)) : topics;
  return clear.length > 1 ? null : lookupFor(message, isAdmin);
}

/** The lookup whose records a piece of writing should be based on. */
export function subjectOf(message: string, isAdmin: boolean) {
  const topic = TOPICS.find(item => item.words.test(message));
  return (isAdmin ? topic?.admin : topic?.employee) || null;
}
/** "And what about November?" keeps the subject of the question before it. */
export const continues = (message: string) => message.length < 60 && /^\s*(and|what about|how about|ok(?:ay)? and|then)\b/i.test(message);

/** The assistant only reads and adds. Saying so must not depend on how a model words it. */
export function refusedChange(message: string) {
  if (!/^\s*(please\s+|can you\s+|could you\s+)*(delete|remove|erase|edit|change|update(?! me| us)|cancel|rename|approve|reject|mark\b.+\b(?:as|done|paid|complete))\b/i.test(message)) return null;
  const page = TOPICS.find(item => item.words.test(message))?.page;
  return `I can look things up and prepare new records, but I can’t change or delete existing ones. ${page ? `Open ${page} to do that.` : 'Open the page that holds the record to do that.'}`;
}
const numbers = (value: string) => (value.replace(/[০-৯]/g, digit => String('০১২৩৪৫৬৭৮৯'.indexOf(digit))).match(/\d[\d,]*(?:\.\d+)?/g) || []).map(item => String(Number(item.replace(/,/g, ''))));

/** Figures of three or more digits in an answer that appear nowhere in what the model was given. */
export function unknownFigures(answer: string, sources: string[]) {
  const known = new Set(sources.flatMap(numbers));
  return [...new Set(numbers(answer))].filter(item => Number(item) >= 100 && !known.has(item));
}
