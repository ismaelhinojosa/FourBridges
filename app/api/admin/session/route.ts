import { adminAccess, getAdminSession } from "@/lib/admin/auth";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
  if (!adminAccess(request.headers)) return Response.json({ authorized: false }, { status: 503, headers });
  const session = await getAdminSession(request.headers);
  return Response.json({ authorized: !!session }, { status: session ? 200 : 401, headers });
}
