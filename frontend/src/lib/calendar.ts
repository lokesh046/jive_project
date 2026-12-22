import { parseUtc } from "./format";

/** The site only stores a start time, so calendar entries last this long. */
export const EVENT_HOURS = 4;

export interface CalendarEvent {
  slug: string;
  title: string;
  description: string;
  start_at: string;
  venue_name: string;
  address: string;
}

const location = (e: CalendarEvent) => [e.venue_name, e.address].filter(Boolean).join(", ");
const window_ = (e: CalendarEvent) => {
  const start = parseUtc(e.start_at);
  return { start, end: new Date(start.getTime() + EVENT_HOURS * 3_600_000) };
};
// 20270105T123000Z
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const note = (e: CalendarEvent, pageUrl: string) => {
  const text = e.description.length > 900 ? `${e.description.slice(0, 900).trimEnd()}…` : e.description;
  return `${text}\n\n${pageUrl}`;
};

export function googleCalendarUrl(e: CalendarEvent, pageUrl: string): string {
  const { start, end } = window_(e);
  const q = new URLSearchParams({
    action: "TEMPLATE", text: e.title, dates: `${stamp(start)}/${stamp(end)}`, details: note(e, pageUrl), location: location(e),
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}

export function outlookCalendarUrl(e: CalendarEvent, pageUrl: string): string {
  const { start, end } = window_(e);
  const q = new URLSearchParams({
    path: "/calendar/action/compose", rru: "addevent", subject: e.title,
    startdt: start.toISOString(), enddt: end.toISOString(), body: note(e, pageUrl), location: location(e),
  });
  return `https://outlook.live.com/calendar/0/deeplink/compose?${q}`;
}

const escapeText = (v: string) => v.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

// Lines in an .ics file are capped at 75 bytes; longer ones continue on the next line after a space.
function fold(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const size = enc.encode(ch).length;
    if (bytes + size > (out.length === 0 ? 75 : 74)) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += size;
  }
  out.push(cur);
  return out.join("\r\n ");
}

/** The text of an .ics file, which Apple Calendar, Outlook and most other calendars open. */
export function icsContent(e: CalendarEvent, pageUrl: string, now = new Date()): string {
  const { start, end } = window_(e);
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//JIVE Experiences//Events//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${e.slug}@jive-experiences`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${escapeText(e.title)}`,
    `DESCRIPTION:${escapeText(note(e, pageUrl))}`,
    `LOCATION:${escapeText(location(e))}`,
    `URL:${pageUrl}`,
    "END:VEVENT", "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

export function downloadIcs(e: CalendarEvent, pageUrl: string): void {
  const url = URL.createObjectURL(new Blob([icsContent(e, pageUrl)], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${e.slug}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
