import { localTestOrigin } from "../../../../lib/local-mail";
import { withLocalReservations, ReservationConflict } from "../../../../lib/local-reservations";
import { googleBusySlots } from "../../../../lib/google-availability";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
function page(title:string,body:string,status=200) {
  return new Response(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(title)} · Four Bridges</title><style>body{font:16px system-ui;background:#dcc5f5;color:#363f4f;margin:0;padding:24px}main{max-width:530px;margin:6vh auto;background:white;border:1px solid #636d7d;border-top:4px solid #c77ef7;border-radius:20px;padding:24px}h1{font-size:25px}small{color:#636d7d}button{font:inherit;padding:12px 18px;border:1px solid #363f4f;border-radius:12px;background:white;color:#363f4f;cursor:pointer;margin:8px 8px 0 0}button[value=approve]{background:#d29bf5;color:#363f4f}button:hover{background:#dcc5f5}button:focus-visible,a:focus-visible{outline:2px solid #363f4f;outline-offset:3px}a{color:#363f4f}</style><main><small>Four Bridges · Prueba interna</small><h1>${escape(title)}</h1>${body}</main></html>`,{status,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"strict-origin","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'"}});
}
const invalid=()=>page("Enlace no disponible","<p>La solicitud ya se procesó, venció o el enlace es incorrecto. Regresa a la página de prueba y actualiza las solicitudes.</p>",409);
export async function GET(request:Request) {
  if(!localTestOrigin(request)) return new Response(null,{status:404});
  const token=new URL(request.url).searchParams.get("token") ?? "";
  try {
    const record=withLocalReservations(db=>db.approval(token));
    if(!record) return invalid();
    const date=new Intl.DateTimeFormat("es",{dateStyle:"full",timeStyle:"short",timeZone:"Europe/Madrid"}).format(record.time);
    return page("Revisa la solicitud",`<p>${escape(date)} · Madrid · 50 min</p><p>Modalidad: ${record.mode==="video"?"Google Meet":"Teléfono"}</p><p>Al aprobar solo se autoriza el horario; no se confirma la cita ni se realiza ningún pago.</p><form method="post" action="/api/local-mail/approval"><input type="hidden" name="token" value="${escape(token)}"><button name="action" value="approve">Aprobar horario</button><button name="action" value="reject">Rechazar horario</button></form>`);
  } catch {return page("No disponible","<p>No se pudo consultar la solicitud.</p>",503);}
}
export async function POST(request:Request) {
  const origin=localTestOrigin(request);
  if(!origin) return new Response(null,{status:404});
  if(request.headers.get("origin")!==origin || !request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) return new Response(null,{status:403});
  const form=await request.formData().catch(()=>null);
  const token=form?.get("token"),action=form?.get("action");
  if(typeof token!=="string" || (action!=="approve"&&action!=="reject")) return invalid();
  try {
    const record=withLocalReservations(db=>db.approval(token));
    if(!record) return invalid();
    if(action==="approve" && (await googleBusySlots([record.time])).length) return page("Horario ocupado","<p>El horario ya no está disponible en Google Calendar. No se aprobó la solicitud.</p>",409);
    withLocalReservations(db=>db.decide(token,action));
    return page(action==="approve"?"Horario aprobado":"Solicitud rechazada","<p>La decisión quedó guardada. Regresa a Four Bridges y actualiza las solicitudes para ver el siguiente correo de prueba.</p><p>Puedes cerrar esta pestaña.</p>");
  } catch(error) {return error instanceof ReservationConflict?invalid():page("No disponible","<p>No se pudo guardar la decisión. Intenta de nuevo.</p>",503);}
}
