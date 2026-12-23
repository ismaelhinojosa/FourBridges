// Fixed consultation duration + turnover according to Four Bridges' requirements.
export const CONSULTATION_MINUTES = 50;
export const BUFFER_MINUTES = 10;
const HOUR = 3600000;
const office = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit",
  weekday: "short", hour: "2-digit", hourCycle: "h23",
});

function inMadrid(time: number) {
  const values = Object.fromEntries(office.formatToParts(time).map(p => [p.type, p.value]));
  return { year: Number(values.year), month: Number(values.month), day: Number(values.day),
    weekday: values.weekday, hour: Number(values.hour) };
}

function dateKey(year: number, month: number, day: number) {
  return year * 10000 + month * 100 + day;
}

function horizon(now: number) {
  const { year, month, day } = inMadrid(now);
  const next = new Date(Date.UTC(year, month, 1));
  const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  return dateKey(next.getUTCFullYear(), next.getUTCMonth() + 1, Math.min(day, lastDay));
}

export function validAppointmentTime(time: unknown, now = Date.now()): time is number {
  // A one-hour minimum lead time is provisional, pending confirmation.
  if (typeof time !== "number" || !Number.isSafeInteger(time) ||
    time % HOUR !== 0 || time < now + HOUR || time > now + 33 * 24 * HOUR) return false;
  const d = inMadrid(time);
  return d.weekday !== "Sat" && d.weekday !== "Sun" && d.hour >= 13 && d.hour <= 19 &&
    dateKey(d.year, d.month, d.day) <= horizon(now);
}

export function scheduleDays(now: number, zone: string) {
  const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone: zone });
  const days = new Map<string, number[]>();
  for (let time = Math.ceil((now + HOUR) / HOUR) * HOUR; time <= now + 33 * 24 * HOUR; time += HOUR) {
    if (!validAppointmentTime(time, now)) continue;
    const key = calendar.format(time);
    if (!days.has(key)) days.set(key, []);
    days.get(key)?.push(time);
  }
  return Array.from(days.values());
}
