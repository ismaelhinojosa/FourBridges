import { scheduleDays } from "../../../lib/appointment-policy";
import { googleBusySlots } from "../../../lib/google-availability";
import { withLocalReservations } from "../../../lib/local-reservations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const reply = (body: object, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET() {
  if (process.env.NODE_ENV !== "development") return reply({ success: false }, 404);
  try {
    const times = scheduleDays(Date.now(), "Europe/Madrid").flat();
    const google = await googleBusySlots(times);
    const local = withLocalReservations(db => db.list()).filter(r => r.state !== "rejected").map(r => r.time);
    const valid = new Set(times);
    return reply({ success: true, source: "google-test", busyTimes: [...new Set([...google, ...local])].filter(t => valid.has(t)) });
  } catch {
    // Never present a slot as available when the calendar cannot be read.
    return reply({ success: false }, 503);
  }
}
