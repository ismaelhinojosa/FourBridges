import "server-only";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { adminConfiguration, isAuthorizedSession, normalizeEmail, SESSION_SECONDS, verifiedAdmin } from "./access-policy";

// Do not initialize OAuth or accept any session until all server-side settings exist.
let instance: ReturnType<typeof makeAuth> | undefined;
function makeAuth(config: NonNullable<ReturnType<typeof adminConfiguration>>) {
  return betterAuth({
    appName: "Four Bridges",
    baseURL: config.origin,
    basePath: "/api/auth",
    secret: config.secret,
    trustedOrigins: [config.origin],
    emailAndPassword: { enabled: false },
    socialProviders: {
      google: {
        clientId: config.clientId,
        clientSecret: config.clientSecret,
        prompt: "select_account",
        accessType: "online",
        requireEmailVerification: true,
        mapProfileToUser(profile) {
          if (!verifiedAdmin(profile.email, profile.email_verified, config.emails)) {
            throw new APIError("FORBIDDEN", { message: "Access denied" });
          }
          // No external profile image and no extra Google permissions.
          return { email: normalizeEmail(profile.email), image: undefined };
        },
      },
    },
    account: { storeStateStrategy: "cookie", storeAccountCookie: false, accountLinking: { enabled: false } },
    session: {
      expiresIn: SESSION_SECONDS,
      disableSessionRefresh: true,
      cookieCache: { enabled: true, strategy: "jwe", maxAge: SESSION_SECONDS, refreshCache: false },
    },
    advanced: { useSecureCookies: true, cookiePrefix: "fourbridges-admin" },
    rateLimit: { enabled: true, window: 60, max: 30 },
    // Avoid library debug/error payloads containing OAuth state or claims. Add redacted audit events before production.
    logger: { disabled: true },
    onAPIError: { errorURL: config.origin + "/admin?error=1" },
  });
}
export function adminAccess(headers: Headers) {
  const config = adminConfiguration(process.env);
  if (!config || headers.get("host") !== config.host) return null;
  instance ??= makeAuth(config);
  return { config, auth: instance };
}
export async function getAdminSession(headers: Headers) {
  const access = adminAccess(headers);
  if (!access) return null;
  try {
    const session = await access.auth.api.getSession({ headers });
    return isAuthorizedSession(session, access.config.emails) ? session : null;
  } catch { return null; }
}
