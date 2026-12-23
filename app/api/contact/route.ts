import nodemailer from "nodemailer";
import {contactMessage} from "../../../lib/contact-mail";
import {sendTestContact,localTestOrigin} from "../../../lib/local-mail";
import { CONSULTATION_MINUTES, validAppointmentTime } from "../../../lib/appointment-policy";

import { googleBusySlots } from "../../../lib/google-availability";
import { ReservationConflict, withLocalReservations } from "../../../lib/local-reservations";

export const runtime = "nodejs";

const invalid = () => Response.json({ success: false }, { status: 400 });

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return invalid();
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return invalid();
  const fields = ["name", "email", "subject", "message"];
  if (fields.some(key => typeof body[key] !== "string" || !body[key].trim())) return invalid();
  if (body.phone !== undefined && typeof body.phone !== "string") return invalid();

  const name = body.name.trim();
  const email = body.email.trim();
  const phone = (body.phone ?? "").trim();
  const subject = body.subject.trim();
  const message = body.message.trim();
  if (
    name.length > 100 || /[\u0000-\u001f\u007f]/.test(name) || email.length > 254 || phone.length > 32 ||
    subject.length > 150 || message.length > 3000 ||
    /[\r\n]/.test(name + email + subject + phone) ||
    !/^[^\s@<>,;:"\\]+@[^\s@<>,;:"\\]+\.[^\s@<>,;:"\\]+$/.test(email) ||
    (phone && !/^(?=.*[0-9])[+0-9 ().-]+$/.test(phone))
  ) return invalid();

  // This route queues local test bookings; the separate, explicitly enabled worker handles test SMTP.
  if (process.env.NODE_ENV !== "production") {
    const slot = body.appointment;
    if (slot !== undefined) {
      if (!slot || !Number.isSafeInteger(slot.time) || !["video", "phone"].includes(slot.mode)) return invalid();
      if (slot.duration !== CONSULTATION_MINUTES || !validAppointmentTime(slot.time) ||
          (slot.mode === "phone" && !phone)) return invalid();
      if (process.env.NODE_ENV === "development") {
        try {
          if ((await googleBusySlots([slot.time])).length) return Response.json({ success: false }, { status: 409 });
          const reservation = withLocalReservations(db => db.reserve(slot.time, slot.mode, Date.now(), name));
          return Response.json({ success: true, preview: true, reservation });
        } catch (error) {
          return Response.json({ success: false }, { status: error instanceof ReservationConflict ? 409 : 503 });
        }
      }
    }
    if(slot===undefined && process.env.NODE_ENV==="development"){
      const origin=localTestOrigin(request);
      if(!origin || request.headers.get("origin")!==origin)return Response.json({success:false},{status:403});
      try{
        const testContactSent=await sendTestContact({name,email,phone,subject,message});
        return Response.json({success:true,preview:true,testContactSent});
      }catch{
        return Response.json({success:false,code:"contact_delivery_uncertain"},{status:502});
      }
    }
    return Response.json({ success: true, preview: true });
  }

  // Production bookings use /api/booking/request. Never accept an appointment on the ordinary contact route.
  if (body.appointment !== undefined) return invalid();

  try {
    const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, CONTACT_EMAIL } = process.env;
    const staging=process.env.BOOKING_STAGE==="staging";
    const destination=staging?process.env.BOOKING_TEST_EMAIL:CONTACT_EMAIL;
    if (!SMTP_HOST || !Number(SMTP_PORT) || !SMTP_USER || !SMTP_PASS || !destination ||
        (staging && !/^[^\s@<>,;:"\\]+@[^\s@<>,;:"\\]+\.[^\s@<>,;:"\\]+$/.test(destination))) {
      return Response.json({ success: false }, { status: 503 });
    }
    const transporter = nodemailer.createTransport({
      host: SMTP_HOST, port: Number(SMTP_PORT), secure: true,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
    const sent=await transporter.sendMail({
      from: SMTP_USER,
      to: destination,
      ...(staging?{}:{replyTo:email}),
      ...contactMessage({name,email,phone,subject,message},staging),
    });
    if(!sent.accepted?.length)throw new Error("Delivery not accepted");
    return Response.json({ success: true });
  } catch {
    return Response.json({ success: false }, { status: 502 });
  }
}
