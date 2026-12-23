import { gmailTestConfig, describeMail, localTestOrigin, deliverTestMail } from "../../../lib/local-mail";
import { mailCanSend, ReservationConflict, withLocalReservations } from "../../../lib/local-reservations";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body: object,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
const validId=(id: unknown): id is string=>typeof id==="string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id);
export async function GET(request: Request) {
  const origin=localTestOrigin(request);
  if(!origin) return reply({success:false},404);
  const id=new URL(request.url).searchParams.get("id");
  if(!validId(id)) return reply({success:false},400);
  try {
    const now=Date.now();
    const records=withLocalReservations(db=>db.listMail(id));
    const hasPreview=records.some(m=>m.kind==="reminder_preview");
    const mail=records.map(m=>({
      id:m.id,kind:m.kind,due:m.due,sent:m.sent,uncertain:!!m.uncertain,scheduled:m.due>now,
      sending:!m.sent && m.leaseUntil>now,
      canSend:mailCanSend(m,now),
      canPreview:m.kind==="reminder" && m.state==="confirmed" && m.time>now && !hasPreview,
      ...describeMail(m,origin)
    }));
    return reply({success:true,configured:!!gmailTestConfig(),mail});
  } catch { return reply({success:false},503); }
}
export async function POST(request: Request) {
  const origin=localTestOrigin(request);
  if(!origin) return reply({success:false},404);
  if(request.headers.get("origin")!==origin || !request.headers.get("content-type")?.startsWith("application/json")) return reply({success:false},403);
  const body=await request.json().catch(()=>null);
  if(!validId(body?.id) || (body.action!==undefined && body.action!=="previewReminder")) return reply({success:false},400);
  try {
    if(!gmailTestConfig())return reply({success:false,code:"gmail_not_configured"},503);
    const mailId=body.action==="previewReminder" ? withLocalReservations(db=>db.prepareReminderPreview(body.id)) : body.id;
    const outcome=await deliverTestMail(mailId,origin);
    if(outcome==="sent") return reply({success:true});
    return reply({success:false,code:outcome},outcome==="not_eligible"?409:outcome==="gmail_not_configured"?503:502);
  } catch(error) {return reply({success:false},error instanceof ReservationConflict?409:503);}
}
