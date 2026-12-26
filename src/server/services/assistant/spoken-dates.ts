/** Reads the dates people write in plain words. Small models get these wrong, so the app works them out itself. */
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DAY = '(\\d{1,2})(?:st|nd|rd|th)?';
export function shiftDate(date: string, days: number) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
function calendarDate(year: number, month: number, day: number) {
  const value = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const parsed = new Date(`${value}T12:00:00Z`);
  return !isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? value : null;
}

/** Every date mentioned, in the order written. `past` decides which Monday or 5 January is meant. */
export function spokenDates(message: string, today: string, past = false): string[] {
  let rest = message.toLowerCase();
  const found: { at: number; date: string }[] = [];
  const take = (pattern: RegExp, read: (match: RegExpExecArray) => (string | null)[]) => {
    for (let match = pattern.exec(rest); match; match = pattern.exec(rest)) {
      const { index } = match;
      read(match).forEach((date, order) => date && found.push({ at: index + order / 10, date }));
      // Blanked out so that a later, shorter pattern cannot read the same words again.
      rest = rest.slice(0, index) + ' '.repeat(match[0].length) + rest.slice(index + match[0].length);
      pattern.lastIndex = index;
    }
  };
  const named = (day: string, month: string, year?: string) => {
    const index = MONTHS.indexOf(month.slice(0, 3));
    if (year) return calendarDate(Number(year), index, Number(day));
    const thisYear = Number(today.slice(0, 4));
    const date = calendarDate(thisYear, index, Number(day));
    if (!date) return null;
    if (!past && date < today) return calendarDate(thisYear + 1, index, Number(day));
    if (past && date > today) return calendarDate(thisYear - 1, index, Number(day));
    return date;
  };
  take(/\b(\d{4}-\d{2}-\d{2})\b/g, ([, date]) => [isNaN(new Date(`${date}T12:00:00Z`).getTime()) ? null : date!]);
  take(new RegExp(`\\b${DAY}\\s*(?:-|–|to|until|till|through|and)\\s*${DAY}\\s+(?:of\\s+)?${MONTH}\\b(?:,?\\s+(\\d{4})\\b)?`, 'g'), match => [named(match[1]!, match[3]!, match[4]), named(match[2]!, match[3]!, match[4])]);
  take(new RegExp(`\\b${MONTH}\\s+${DAY}\\s*(?:-|–|to|until|till|through|and)\\s*${DAY}\\b(?!\\s*(?:am|pm|:))(?:,?\\s+(\\d{4})\\b)?`, 'g'), match => [named(match[2]!, match[1]!, match[4]), named(match[3]!, match[1]!, match[4])]);
  take(new RegExp(`\\b${DAY}\\s+(?:of\\s+)?${MONTH}\\b(?:,?\\s+(\\d{4})\\b)?`, 'g'), match => [named(match[1]!, match[2]!, match[3])]);
  take(new RegExp(`\\b${MONTH}\\s+${DAY}\\b(?:,?\\s+(\\d{4})\\b)?`, 'g'), match => [named(match[2]!, match[1]!, match[3])]);
  take(/\bday after tomorrow\b|পরশু/g, () => [shiftDate(today, past ? -2 : 2)]);
  take(/\btomorrow\b|\btmrw\b|আগামীকাল|আগামী কাল/g, () => [shiftDate(today, 1)]);
  take(/\byesterday\b|গতকাল/g, () => [shiftDate(today, -1)]);
  take(/\btoday\b|\btonight\b|\bthis (?:morning|afternoon|evening)\b|আজ/g, () => [today]);
  take(/\bin (\d{1,3}) (day|week)s?\b/g, match => [shiftDate(today, Number(match[1]) * (match[2] === 'week' ? 7 : 1))]);
  take(/\b(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:rs?|rsday)?|fri(?:day)?|sat(?:urday)?)\b/g, match => {
    const target = WEEKDAYS.findIndex(name => name.startsWith(match[1]!.slice(0, 3)));
    if (past) return [shiftDate(today, -((weekday(today) - target + 7) % 7 || 7))];
    return [shiftDate(today, (target - weekday(today) + 7) % 7 || 7)];
  });
  return found.sort((a, b) => a.at - b.at).map(item => item.date).filter((date, index, all) => all.indexOf(date) === index);
}

/** The month (YYYY-MM) or year (YYYY) a question about the past is about. */
export function spokenPeriod(message: string, today: string) {
  const text = message.toLowerCase();
  const thisYear = Number(today.slice(0, 4));
  const month = new RegExp(`\\b${MONTH}\\b(?:,?\\s+(\\d{4})\\b)?`).exec(text);
  if (month) {
    const number = MONTHS.indexOf(month[1]!.slice(0, 3)) + 1;
    const year = month[2] ? Number(month[2]) : number > Number(today.slice(5, 7)) ? thisYear - 1 : thisYear;
    return `${year}-${String(number).padStart(2, '0')}`;
  }
  if (/\b(last|previous) month\b|গত মাস/.test(text)) return shiftDate(`${today.slice(0, 7)}-01`, -1).slice(0, 7);
  if (/\b(last|previous) year\b/.test(text)) return String(thisYear - 1);
  if (/\bthis year\b/.test(text)) return String(thisYear);
  return /\b(20\d{2}-\d{2})\b/.exec(text)?.[1] || /\b(20\d{2})\b/.exec(text)?.[1] || today.slice(0, 7);
}

/** The time of day that was written, as HH:MM, or null. A model tends to fill in the current time instead. */
export function spokenTime(message: string) {
  const text = message.toLowerCase().replace(/[০-৯]/g, digit => String('০১২৩৪৫৬৭৮৯'.indexOf(digit)));
  if (/\b(noon|midday)\b/.test(text)) return '12:00';
  if (/\bmidnight\b/.test(text)) return '00:00';
  const match = /\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m|p\.m)\b/.exec(text) || /\b(\d{1,2}):(\d{2})\b/.exec(text) || /\b(\d{1,2})(?:[:.](\d{2}))?\s*(?:o['’]?clock|টা)/.exec(text) || /\bat (\d{1,2})(?:[:.](\d{2}))?\b(?!\s*[%\d])/.exec(text);
  if (!match) return null;
  let hour = Number(match[1]);
  const half = match[3]?.[0] || (/\bmorning\b|সকাল|ভোর/.test(text) ? 'a' : /\b(afternoon|evening|tonight)\b|দুপুর|বিকাল|বিকেল|সন্ধ্যা|রাত/.test(text) ? 'p' : '');
  if (half === 'p' && hour < 12) hour += 12;else if (half === 'a' && hour === 12) hour = 0;
  // "At 3" during a working day means the afternoon.
  else if (!half && !/^0/.test(match[1]!) && hour >= 1 && hour <= 6) hour += 12;
  const minute = match[2] || '00';
  return hour < 24 && Number(minute) < 60 ? `${String(hour).padStart(2, '0')}:${minute}` : null;
}

/** Gives the model the coming week so that it can also talk about dates correctly. */
export function calendarNote(today: string) {
  const name = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
  return `Today is ${name(today)} ${today}. Tomorrow is ${name(shiftDate(today, 1))} ${shiftDate(today, 1)}. Then ${[2, 3, 4, 5, 6].map(days => `${name(shiftDate(today, days))} ${shiftDate(today, days)}`).join(', ')}.`;
}
