import { googleBusySlots } from "../../../lib/google-availability";
import { googleSession, ensureTestEvent, CalendarSlotOccupied, ConferencePending, ConferenceFailed } from "../../../lib/google-events";
import { ReservationConflict, ReservationInvalid, withLocalReservations } from "../../../lib/local-reservations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const reply = (body: object, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET() {
  if (process.env.NODE_ENV !== "development") return reply({ success: false }, 404);
  try {
    return reply({ success: true, reservations: withLocalReservations(db => db.list()) });
  } catch {
    return reply({ success: false }, 503);
  }
}

export async function POST(request: Request) {
  if (process.env.NODE_ENV !== "development") return reply({ success: false }, 404);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply({ success: false }, 400);
  const body = await request.json().catch(() => null);
  if (!body || typeof body.id !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(body.id) ||
      !["approve", "reject", "verify"].includes(body.action)) return reply({ success: false }, 400);
  try {
    if (body.action === "verify") {
      const session = await googleSession();
      const { record, claim, done } = withLocalReservations(db => db.beginConfirmation(body.id, session.calendarId));
      if (done) return reply({ success:true, reservation:record });
      try {
        const result = await ensureTestEvent(record,claim.event_id,session,()=>withLocalReservations(db=>db.markAttempted(body.id,claim.lease)));
        const reservation=withLocalReservations(db=>db.finishConfirmation(body.id,claim.lease,result.meetUrl));
        return reply({ success:true, reservation });
      } finally {
        withLocalReservations(db=>db.releaseConfirmation(body.id,claim.lease));
      }
    }
    if (body.action === "approve") {
      const current = withLocalReservations(db => db.list().find(r => r.id === body.id));
      if (!current) return reply({ success: false }, 400);
      if ((await googleBusySlots([current.time])).length) return reply({ success: false, code:"occupied" }, 409);
    }
    return reply({ success: true, reservation: withLocalReservations(db => db.transition(body.id, body.action)) });
  } catch (error) {
    if (error instanceof ConferencePending) return reply({ success:false, code:"meet_pending" }, 409);
    if (error instanceof ConferenceFailed) return reply({ success:false, code:"meet_failed" }, 409);
    if (error instanceof CalendarSlotOccupied) return reply({ success:false, code:"occupied" }, 409);
    return reply({ success: false }, error instanceof ReservationConflict ? 409 : error instanceof ReservationInvalid ? 400 : 503);
  }
}
