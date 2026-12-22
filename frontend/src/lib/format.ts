// Backend may return timestamps without an offset (SQLite); treat those as UTC.
export function parseUtc(iso: string): Date {
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso + "Z");
}

export function formatDate(iso: string, tz: string): string {
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: tz }).format(parseUtc(iso));
}

export function formatTime(iso: string, tz: string): string {
  return new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: tz }).format(parseUtc(iso));
}

export function dayParts(iso: string, tz: string) {
  const d = parseUtc(iso);
  return {
    day: new Intl.DateTimeFormat("en-IN", { day: "2-digit", timeZone: tz }).format(d),
    month: new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: tz }).format(d).toUpperCase(),
  };
}

export const isPast = (iso: string) => parseUtc(iso).getTime() < Date.now();

/* ---- wall-clock in a timezone <-> UTC (for the admin date/time input) ---- */
function offsetMs(utcMs: number, tz: string): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(new Date(utcMs)).map((x) => [x.type, x.value]),
  );
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - utcMs;
}

/** "2027-01-05T18:00" interpreted in tz -> ISO UTC string */
export function zonedToUtcIso(local: string, tz: string): string {
  const [d, t] = local.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const [hh, mm] = t.split(":").map(Number);
  const asUtc = Date.UTC(y, m - 1, day, hh, mm);
  let ms = asUtc - offsetMs(asUtc, tz);
  ms = asUtc - offsetMs(ms, tz); // second pass handles DST boundaries
  return new Date(ms).toISOString();
}

/** ISO UTC -> "YYYY-MM-DDTHH:mm" wall-clock in tz */
export function utcToZonedLocal(iso: string, tz: string): string {
  const ms = parseUtc(iso).getTime();
  return new Date(ms + offsetMs(ms, tz)).toISOString().slice(0, 16);
}

export function timezoneList(): string[] {
  try {
    const all = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone");
    if (all?.length) return all;
  } catch { /* fall through */ }
  return ["Asia/Kolkata", "UTC", "Asia/Dubai", "Asia/Singapore", "Europe/London", "America/New_York"];
}
