// Access decisions are always repeated on the server. No wildcard/domain grants.
export const SESSION_SECONDS = 30 * 60;
export const adminLocales = ["en", "es", "pt"] as const;
export type AdminLocale = typeof adminLocales[number];
export function adminLocale(value: unknown): AdminLocale {
  return typeof value === "string" && adminLocales.includes(value as AdminLocale) ? value as AdminLocale : "en";
}
export function adminPath(locale: AdminLocale) {
  return locale === "en" ? "/admin" : "/" + locale + "/admin";
}
export function normalizeEmail(email: unknown): string {
  return typeof email === "string" ? email.trim().toLowerCase() : "";
}
export function allowedEmails(value: string | undefined) {
  const emails = (value || "").split(",").map(normalizeEmail).filter(Boolean);
  return new Set(emails.filter(email => /^[^\s@*,]+@[^\s@*,]+\.[^\s@*,]+$/.test(email)));
}
export function verifiedAdmin(email: unknown, verified: unknown, allowlist: ReadonlySet<string>) {
  return verified === true && allowlist.has(normalizeEmail(email));
}
export function adminConfiguration(env: NodeJS.ProcessEnv) {
  const emails = allowedEmails(env.FOURBRIDGES_ADMIN_EMAILS);
  const secret = env.FOURBRIDGES_ADMIN_SECRET;
  const clientId = env.FOURBRIDGES_GOOGLE_CLIENT_ID;
  const clientSecret = env.FOURBRIDGES_GOOGLE_CLIENT_SECRET;
  // Explicit opt-in; incomplete configuration always denies.
  if (env.FOURBRIDGES_ADMIN_ENABLED !== "1" || !secret || secret.length < 32 || !clientId || !clientSecret || !emails.size) return null;
  try {
    const url = new URL(env.FOURBRIDGES_ADMIN_ORIGIN || "");
    if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    return { origin: url.origin, host: url.host, secret, clientId, clientSecret, emails };
  } catch { return null; }
}
export function isAuthorizedSession(session: unknown, allowlist: ReadonlySet<string>, now = Date.now()) {
  if (!session || typeof session !== "object") return false;
  const s = session as { user?: { email?: unknown; emailVerified?: unknown }; session?: { createdAt?: unknown; expiresAt?: unknown } };
  const time = (value: unknown) => value instanceof Date ? value.getTime() : typeof value === "string" ? Date.parse(value) : NaN;
  const created = time(s.session?.createdAt), expires = time(s.session?.expiresAt);
  return verifiedAdmin(s.user?.email, s.user?.emailVerified, allowlist) &&
    Number.isFinite(created) && Number.isFinite(expires) && created <= now &&
    expires > now && now - created < SESSION_SECONDS * 1000;
}
