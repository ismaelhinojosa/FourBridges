import { adminAccess } from "@/lib/admin/auth";
import { adminLocale, adminPath } from "@/lib/admin/access-policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const privateHeaders = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" };
const fail = (status: number) => Response.json({ error: "Access unavailable" }, { status, headers: privateHeaders });

function secure(response: Response) {
  const h = new Headers(response.headers);
  for (const [k,v] of Object.entries(privateHeaders)) h.set(k,v);
  // Preserve all distinct OAuth cookies.
  h.delete("set-cookie");
  for (const cookie of response.headers.getSetCookie()) h.append("set-cookie", cookie);
  return new Response(response.body, { status: response.status, headers: h });
}
export async function GET(request: Request) {
  const access = adminAccess(request.headers);
  if (!access) return fail(503);
  // Expose only Google's server-side OAuth callback, not generic identity endpoints.
  if (new URL(request.url).pathname !== "/api/auth/callback/google") return fail(404);
  try { return secure(await access.auth.handler(request)); }
  catch { return secure(Response.redirect(access.config.origin + "/admin?error=1", 303)); }
}
export async function POST(request: Request) {
  const access = adminAccess(request.headers);
  if (!access) return fail(503);
  if (request.headers.get("origin") !== access.config.origin || request.headers.get("content-type")?.split(";")[0] !== "application/json") return fail(403);
  const path = new URL(request.url).pathname;
  if (path !== "/api/auth/sign-in/social" && path !== "/api/auth/sign-out") return fail(404);
  let body: Record<string, unknown> = {};
  if (path.endsWith("/social")) {
    // Limit this request to a language selection. Never accept user-supplied tokens, scopes, or redirect URLs.
    const reader = request.body?.getReader();
    if (!reader) return fail(400);
    let bytes = 0, text = "";
    const decoder = new TextDecoder();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 256) { await reader.cancel(); return fail(413); }
        text += decoder.decode(value, { stream: true });
      }
      const input = JSON.parse(text + decoder.decode());
      if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some(k => k !== "locale")) return fail(400);
      const callbackURL = access.config.origin + adminPath(adminLocale(input.locale));
      body = { provider: "google", callbackURL, errorCallbackURL: callbackURL + "?error=1", disableRedirect: true };
    } catch { return fail(400); }
  }
  const h = new Headers(request.headers);
  h.delete("content-length");
  try {
    return secure(await access.auth.handler(new Request(access.config.origin + path, { method: "POST", headers: h, body: JSON.stringify(body) })));
  } catch { return fail(400); }
}
