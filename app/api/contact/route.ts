import nodemailer from "nodemailer";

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
    name.length > 100 || email.length > 254 || phone.length > 32 ||
    subject.length > 150 || message.length > 3000 ||
    /[\r\n]/.test(name + email + subject + phone) ||
    !/^[^\s@<>,;:"\\]+@[^\s@<>,;:"\\]+\.[^\s@<>,;:"\\]+$/.test(email) ||
    (phone && !/^(?=.*[0-9])[+0-9 ().-]+$/.test(phone))
  ) return invalid();

  // Development and tests must never open an SMTP connection.
  if (process.env.NODE_ENV !== "production") {
    return Response.json({ success: true, preview: true });
  }

  try {
    const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, CONTACT_EMAIL } = process.env;
    if (!SMTP_HOST || !Number(SMTP_PORT) || !SMTP_USER || !SMTP_PASS || !CONTACT_EMAIL) {
      return Response.json({ success: false }, { status: 503 });
    }
    const transporter = nodemailer.createTransport({
      host: SMTP_HOST, port: Number(SMTP_PORT), secure: true,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
    await transporter.sendMail({
      from: SMTP_USER,
      to: CONTACT_EMAIL,
      replyTo: email,
      subject: "Four Bridges · " + subject,
      text: [
        "Name: " + name, "Email: " + email, "Phone: " + (phone || "—"),
        "Subject: " + subject, "", message,
      ].join("\n"),
    });
    return Response.json({ success: true });
  } catch {
    return Response.json({ success: false }, { status: 502 });
  }
}
