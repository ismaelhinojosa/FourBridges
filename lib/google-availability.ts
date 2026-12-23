// Local-only Google Calendar availability and credentials. Only the configured secondary calendar.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BUFFER_MINUTES, CONSULTATION_MINUTES } from "./appointment-policy";

const MINUTE = 60000;
const DIR = ".fourbridges-local";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const FREEBUSY_URL = "https://www.googleapis.com/calendar/v3/freeBusy";
const SCOPES = ["https://www.googleapis.com/auth/calendar.events.freebusy", "https://www.googleapis.com/auth/calendar.events.owned"];
const hasScopes = (value: unknown) => typeof value === "string" && SCOPES.every(scope => value.split(/\s+/).includes(scope));
type Interval = { start: number; end: number };
type Config = { calendarId: string; refreshToken: string; clientId: string; clientSecret: string };
let cache: { key: string; token: string; expires: number } | undefined;

export class CalendarUnavailable extends Error {}

function config(): Config {
  if (process.env.NODE_ENV !== "development" && process.env.NODE_ENV !== "test") throw new CalendarUnavailable();
  try {
    const credentials = JSON.parse(readFileSync(join(process.cwd(), DIR, "google-oauth.json"), "utf8").replace(/^\uFEFF/, ""));
    const info = JSON.parse(readFileSync(join(process.cwd(), DIR, "google-calendar.json"), "utf8"));
    const { calendarId, refreshToken } = info;
    const clientId = credentials.installed?.client_id;
    const clientSecret = credentials.installed?.client_secret;
    // Only a named secondary test calendar, never the primary calendar.
    if (typeof calendarId !== "string" || !/^[^\s@]{1,200}@group\.calendar\.google\.com$/i.test(calendarId) ||
        typeof refreshToken !== "string" || !refreshToken || !hasScopes(info.scope) ||
        typeof clientId !== "string" || !clientId || typeof clientSecret !== "string" || !clientSecret) {
      throw new CalendarUnavailable();
    }
    return { calendarId, refreshToken, clientId, clientSecret };
  } catch {
    throw new CalendarUnavailable();
  }
}

async function tokenFor(c: Config, request: typeof fetch): Promise<string> {
  const key = c.clientId + "|" + c.refreshToken;
  if (cache?.key === key && cache.expires > Date.now()) return cache.token;
  const response = await request(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({ client_id: c.clientId, client_secret: c.clientSecret, refresh_token: c.refreshToken, grant_type: "refresh_token" }),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    cache: "no-store", signal: AbortSignal.timeout(8000),
  });
  const result = await response.json();
  if (!response.ok || typeof result.access_token !== "string" || !result.access_token || !Number.isFinite(result.expires_in)) {
    throw new CalendarUnavailable();
  }
  if (typeof result.scope === "string" && !hasScopes(result.scope)) throw new CalendarUnavailable();
  cache = { key, token: result.access_token, expires: Date.now() + Math.max(0, Math.min(3600, result.expires_in) - 60) * 1000 };
  return cache.token;
}

export function slotsOverlapping(times: number[], intervals: Interval[]): number[] {
  return times.filter(time => intervals.some(busy =>
    busy.start < time + (CONSULTATION_MINUTES + BUFFER_MINUTES) * MINUTE &&
    busy.end > time - BUFFER_MINUTES * MINUTE
  ));
}

export function parseBusyCalendar(payload: unknown, calendarId: string): Interval[] {
  const data = payload as { calendars?: Record<string, { errors?: unknown[]; busy?: { start: string; end: string }[] }> };
  const entry = data?.calendars?.[calendarId];
  if (!entry || (entry.errors && entry.errors.length > 0) || !Array.isArray(entry.busy)) throw new CalendarUnavailable();
  return entry.busy.map(item => {
    const start = Date.parse(item?.start);
    const end = Date.parse(item?.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) throw new CalendarUnavailable();
    return { start, end };
  });
}

export async function googleSession(request: typeof fetch = fetch) {
  const c = config();
  return { calendarId: c.calendarId, token: await tokenFor(c, request) };
}

// Read the authoritative free/busy state on every availability request and every reservation attempt.
export async function googleBusySlots(times: number[], request: typeof fetch = fetch, expectedCalendarId?: string): Promise<number[]> {
  const c = config();
  if (expectedCalendarId && c.calendarId !== expectedCalendarId) throw new CalendarUnavailable();
  if (!times.length) return [];
  try {
    const token = await tokenFor(c, request);
    const response = await request(FREEBUSY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({
        timeMin: new Date(Math.min(...times) - BUFFER_MINUTES * MINUTE).toISOString(),
        timeMax: new Date(Math.max(...times) + (CONSULTATION_MINUTES + BUFFER_MINUTES) * MINUTE).toISOString(),
        timeZone: "Europe/Madrid",
        items: [{ id: c.calendarId }],
      }),
      cache: "no-store", signal: AbortSignal.timeout(8000),
    });
    if (response.status === 401) cache = undefined;
    if (!response.ok) throw new CalendarUnavailable();
    return slotsOverlapping(times, parseBusyCalendar(await response.json(), c.calendarId));
  } catch {
    throw new CalendarUnavailable();
  }
}
