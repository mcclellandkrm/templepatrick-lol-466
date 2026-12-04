import eventsFile from '../data/events.json';
import lodge from '../data/lodge.json';

export type Recurrence = 'monthly-first-tuesday' | 'yearly' | null;

export interface DiaryEvent {
  id: string;
  title: string;
  summary: string;
  location: string;
  recurrence: Recurrence;
  allDay: boolean;
  start: string;
  end: string | null;
  link: string | null;
  linkLabel: string | null;
}

export interface ListedEvent extends DiaryEvent {
  nextDate: string;
  whenLabel: string;
}

const diary = eventsFile.events as DiaryEvent[];

export function belfastToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: eventsFile.timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function firstTuesday(year: number, monthIndex: number): string {
  const weekday = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const day = 1 + ((2 - weekday + 7) % 7);
  return `${year}-${pad(monthIndex + 1)}-${pad(day)}`;
}

export function nextFirstTuesday(today: string): string {
  let year = Number(today.slice(0, 4));
  let month = Number(today.slice(5, 7)) - 1;
  for (let i = 0; i < 24; i += 1) {
    const candidate = firstTuesday(year, month);
    if (candidate >= today) return candidate;
    month += 1;
    if (month > 11) {
      month = 0;
      year += 1;
    }
  }
  return today;
}

function nextYearly(anchor: string, today: string): string {
  const monthDay = anchor.slice(5, 10);
  const thisYear = `${today.slice(0, 4)}-${monthDay}`;
  if (thisYear >= today) return thisYear;
  return `${Number(today.slice(0, 4)) + 1}-${monthDay}`;
}

export function nextDateFor(event: DiaryEvent, today: string): string | null {
  if (event.recurrence === 'monthly-first-tuesday') return nextFirstTuesday(today);
  if (event.recurrence === 'yearly') return nextYearly(event.start, today);
  const day = event.start.slice(0, 10);
  return day >= today ? day : null;
}

function formatDay(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function formatClock(isoLocal: string): string {
  const time = isoLocal.split('T')[1] ?? '';
  const [hourText, minuteText] = time.split(':');
  const hour = Number(hourText);
  if (Number.isNaN(hour)) return '';
  const suffix = hour >= 12 ? 'pm' : 'am';
  const hour12 = hour % 12 || 12;
  const minutes = minuteText === '00' || !minuteText ? '' : `:${minuteText}`;
  return `${hour12}${minutes}${suffix}`;
}

export function whenLabel(event: DiaryEvent, nextDate: string): string {
  const day = formatDay(nextDate);
  if (event.allDay || !event.start.includes('T')) {
    if (event.recurrence === 'monthly-first-tuesday') {
      return `${day} · first Tuesday of every month`;
    }
    if (event.recurrence === 'yearly') {
      return `${day} · every year`;
    }
    return day;
  }
  const clock = formatClock(event.start);
  return clock ? `${day}, ${clock}` : day;
}

export function upcomingEvents(now = new Date()): ListedEvent[] {
  const today = belfastToday(now);
  return diary
    .map((event) => {
      const nextDate = nextDateFor(event, today);
      if (!nextDate) return null;
      return { ...event, nextDate, whenLabel: whenLabel(event, nextDate) };
    })
    .filter((event): event is ListedEvent => event !== null)
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate) || a.title.localeCompare(b.title));
}

function icsEscape(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\n|\r/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function fold(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let rest = line;
  let first = true;
  while (rest.length > 0) {
    const max = first ? 75 : 74;
    let used = 0;
    let take = 0;
    for (const char of rest) {
      const size = encoder.encode(char).length;
      if (used + size > max) break;
      used += size;
      take += char.length;
    }
    if (take === 0) {
      take = 1;
    }
    const chunk = rest.slice(0, take);
    parts.push(first ? chunk : ` ${chunk}`);
    rest = rest.slice(take);
    first = false;
  }
  return parts.join('\r\n');
}

function stamp(now: Date): string {
  return now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function icsDate(isoDate: string): string {
  return isoDate.slice(0, 10).replace(/-/g, '');
}

function icsDateTime(isoLocal: string): string {
  const [date, time = '00:00:00'] = isoLocal.split('T');
  const [hour = '00', minute = '00', second = '00'] = time.split(':');
  return `${date.replace(/-/g, '')}T${hour}${minute}${second.slice(0, 2)}`;
}

function addMinutes(isoLocal: string, minutes: number): string {
  const [date, time = '00:00:00'] = isoLocal.split('T');
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day, hour, minute + minutes));
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}T${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}:00`;
}

function absoluteLink(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${lodge.siteUrl.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
}

const BELFAST_ZONE = [
  'BEGIN:VTIMEZONE',
  'TZID:Europe/Belfast',
  'BEGIN:STANDARD',
  'DTSTART:19701025T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0000',
  'TZNAME:GMT',
  'END:STANDARD',
  'BEGIN:DAYLIGHT',
  'DTSTART:19700329T010000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'TZOFFSETFROM:+0000',
  'TZOFFSETTO:+0100',
  'TZNAME:BST',
  'END:DAYLIGHT',
  'END:VTIMEZONE',
];

export function buildCalendar(now = new Date()): string {
  const today = belfastToday(now);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Templepatrick LOL 466//Events//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsEscape(eventsFile.calendarName)}`,
    `X-WR-TIMEZONE:${eventsFile.timezone}`,
    ...BELFAST_ZONE,
  ];

  for (const event of diary) {
    const nextDate = nextDateFor(event, today);
    if (!nextDate) continue;

    const description = [event.summary];
    if (!event.allDay && event.start.includes('T') && !event.end) {
      description.push('No finish time is published. This reminder lasts one hour from the published start.');
    }

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${event.id}@templepatrick-lol-466.netlify.app`);
    lines.push(`DTSTAMP:${stamp(now)}`);
    lines.push(`SUMMARY:${icsEscape(event.title)}`);
    lines.push(`DESCRIPTION:${icsEscape(description.join(' '))}`);

    if (event.allDay || !event.start.includes('T')) {
      const anchor = event.recurrence === 'monthly-first-tuesday'
        ? event.start.slice(0, 10)
        : event.recurrence === 'yearly'
          ? event.start.slice(0, 10)
          : nextDate;
      lines.push(`DTSTART;VALUE=DATE:${icsDate(anchor)}`);
    } else {
      const finish = event.end ?? addMinutes(event.start, 60);
      lines.push(`DTSTART;TZID=${eventsFile.timezone}:${icsDateTime(event.start)}`);
      lines.push(`DTEND;TZID=${eventsFile.timezone}:${icsDateTime(finish)}`);
    }

    if (event.recurrence === 'monthly-first-tuesday') {
      lines.push('RRULE:FREQ=MONTHLY;BYDAY=1TU');
    } else if (event.recurrence === 'yearly') {
      lines.push('RRULE:FREQ=YEARLY');
    }

    if (event.location) lines.push(`LOCATION:${icsEscape(event.location)}`);
    if (event.link) lines.push(`URL:${absoluteLink(event.link)}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

export const calendarFileName = eventsFile.calendarFileName;
export const eventsPage = eventsFile.page;
