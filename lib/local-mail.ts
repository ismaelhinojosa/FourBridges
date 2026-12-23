import nodemailer from "nodemailer";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ReservationConflict, withLocalReservations, type TestMail } from "./local-reservations";
import {contactMessage,type ContactData} from "./contact-mail";

export function gmailTestConfig() {
  if(process.env.NODE_ENV!=="development") return null;
  try {
    const data=JSON.parse(readFileSync(join(process.cwd(),".fourbridges-local","gmail-test.json"),"utf8").replace(/^\uFEFF/,""));
    const user=typeof data.user==="string"?data.user.trim():"";
    const pass=typeof data.appPassword==="string"?data.appPassword.replace(/\s/g,""):"";
    if (!/^[a-z0-9.]+@gmail\.com$/i.test(user) || !/^[a-z0-9]{16}$/i.test(pass)) return null;
    return {user,pass};
  } catch {return null;}
}

const date = new Intl.DateTimeFormat("es", {
  dateStyle:"full", timeStyle:"short", timeZone:"Europe/Madrid",
});
export function describeMail(mail: TestMail, origin: string) {
  const when=date.format(mail.time)+" · Madrid · 50 minutos";
  const method=mail.mode==="video" ? "Google Meet" : "Teléfono";
  const url=mail.token && mail.state==="pending" ? origin+"/api/local-mail/approval?token="+mail.token : "";
  const link=mail.meetUrl && /^https:\/\/meet\.google\.com\/[a-z0-9-]+$/i.test(mail.meetUrl) ? mail.meetUrl : "";
  const header="[PRUEBA] Four Bridges · ";
  const footer="\n\nPrueba interna. No corresponde a una cita de un cliente real. No realices ninguna transferencia.";
  const messages = {
    request:["Nueva solicitud de consulta", "Asesora: revisa la solicitud y elige aprobar o rechazar.\n"+when+"\nModalidad: "+method+"\n\n"+(url ? "Revisar solicitud (en la misma computadora):\n"+url : "La solicitud ya fue procesada.")],
    receipt:["Recibimos tu solicitud", "Recibimos la solicitud de horario: "+when+".\nModalidad: "+method+"\nTe avisaremos cuando la asesora revise la disponibilidad. Aún no está confirmada."],
    payment:["Horario aprobado · instrucciones de pago", "La asesora aprobó tu horario preferido: "+when+".\nModalidad: "+method+"\nEl siguiente paso será pagar por transferencia bancaria.\nImporte, moneda y datos bancarios pendientes de configurar.\nLa cita se confirma después de verificar el pago."],
    rejected:["Solicitud no aprobada", "No pudimos aprobar el horario solicitado: "+when+".\nLa asesora puede coordinar otro horario por correo. No se solicita ningún pago."],
    confirmation:["Consulta confirmada", "Se registró la cita de prueba tras simular la verificación del pago.\n"+when+"\nModalidad: "+method+(link?"\nEnlace de prueba: "+link:"")+"\nSi necesitas cambiar la fecha, comunícate con la asesora."],
    reminder_preview:["Vista previa del recordatorio", "Este es un recordatorio de muestra enviado manualmente. No significa que falte una hora para la cita y no cambia su recordatorio programado.\nTu consulta de prueba está programada para "+when+".\nModalidad: "+method+(link?"\nEnlace de prueba: "+link:"")],
    reminder:["Recordatorio de consulta", "Tu consulta de prueba está programada para "+when+".\nModalidad: "+method+(link?"\nEnlace de prueba: "+link:"")],
  };
  const [subject,body]=messages[mail.kind];
  const displayName=mail.displayName?.trim()||"";
  const greeting=mail.kind==="request"
    ? (displayName?"Cliente de prueba: "+displayName+"\n\n":"")
    : (displayName?"Hola, "+displayName+":\n\n":"Hola:\n\n");
  return {subject:header+subject,body:greeting+body+footer,approvalUrl:url};
}
export function localTestOrigin(request: Request) {
  if(process.env.NODE_ENV!=="development") return null;
  const url=new URL(request.url);
  // Only serve the inbox and decisions on a loopback address, not a LAN or a public host.
  if(url.protocol!=="http:" || !["localhost","127.0.0.1","[::1]"].includes(url.hostname)) return null;
  return url.origin;
}
const safe=(value:string)=>value.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));

// Email-client-friendly HTML; no remote images, trackers or user-supplied markup.
export function htmlTestMail(mail:TestMail,origin:string) {
  const {subject,body,approvalUrl}=describeMail(mail,origin);
  const title=subject.replace("[PRUEBA] Four Bridges · ","");
  const paragraphs=body.split("\n\nPrueba interna.")[0].split("\n").filter(line=>line&&!line.startsWith("http://")&&!line.startsWith("Enlace de prueba:")&&!line.startsWith("Revisar solicitud (en la misma computadora):"));
  const meet=(mail.kind==="confirmation"||mail.kind==="reminder"||mail.kind==="reminder_preview") && mail.meetUrl && /^https:\/\/meet\.google\.com\/[a-z0-9-]+$/i.test(mail.meetUrl) ? mail.meetUrl : "";
  const href=approvalUrl||meet;
  const action=approvalUrl?"Revisar solicitud":"Abrir Google Meet";
  const actionBlock=href?`<table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="#75429d" style="border-radius:8px;"><a href="${safe(href)}" style="display:inline-block;padding:13px 22px;font:600 15px Arial,sans-serif;color:#ffffff;text-decoration:none;">${action}</a></td></tr></table><p style="font-size:12px;color:#686170;overflow-wrap:anywhere;">${approvalUrl?"Disponible en la misma computadora donde se ejecuta Four Bridges.":"Enlace de la videollamada de prueba."}</p>`:"";
  return `<!doctype html><html lang="es"><body style="margin:0;padding:0;background:#f6f3f8;color:#34323c;font-family:Arial,sans-serif;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f3f8;"><tr><td align="center" style="padding:24px 10px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e4dbe9;border-radius:16px;"><tr><td style="padding:24px 28px;border-bottom:1px solid #e4dbe9;"><div style="font-size:19px;color:#4a365c;font-weight:600;letter-spacing:2px;">FOUR BRIDGES</div><div style="font-size:11px;color:#81758d;letter-spacing:1px;margin-top:5px;">ASSESSORIA INTERNACIONAL</div></td></tr><tr><td style="padding:26px 28px;"><div style="font-size:12px;color:#75429d;font-weight:bold;">PRUEBA INTERNA</div><h1 style="font-size:23px;margin:12px 0 20px;line-height:1.3;color:#34323c;">${safe(title)}</h1>${paragraphs.map(p=>`<p style="font-size:15px;line-height:1.65;margin:0 0 13px;color:#50485a;">${safe(p)}</p>`).join("")}${actionBlock}</td></tr><tr><td style="padding:18px 28px;background:#faf7fc;border-top:1px solid #e4dbe9;color:#716481;font-size:12px;line-height:1.6;border-radius:0 0 16px 16px;">Este correo es una prueba interna, no una cita real. No realices ninguna transferencia.</td></tr></table></td></tr></table></body></html>`;
}

export async function sendTestMail(mail: TestMail, origin: string) {
  if(process.env.NODE_ENV!=="development") throw new Error("Disabled");
  const config=gmailTestConfig();
  if(!config) throw new Error("Missing test Gmail");
  const {subject,body}=describeMail(mail,origin);
  const transport=nodemailer.createTransport({
    host:"smtp.gmail.com",port:465,secure:true,
    auth:{user:config.user,pass:config.pass},
    connectionTimeout:15000,greetingTimeout:15000,socketTimeout:25000,
  });
  // Recipient and sender are always the same configured test address; never use the form email.
  const result=await transport.sendMail({from:config.user,to:config.user,subject,text:body,html:htmlTestMail(mail,origin),
    messageId:"<fb-"+mail.id+"@fourbridges-test.local>"});
  if(!result.accepted?.length) throw new Error("Delivery not accepted");
}

// Direct, explicit local enquiry test. The supplied address is never used as a mail header.
export async function sendTestContact(data:ContactData) {
  const config=gmailTestConfig();
  if(!config)return false;
  const transport=nodemailer.createTransport({
    host:"smtp.gmail.com",port:465,secure:true,
    auth:{user:config.user,pass:config.pass},
    connectionTimeout:15000,greetingTimeout:15000,socketTimeout:25000,
  });
  const result=await transport.sendMail({from:config.user,to:config.user,...contactMessage(data,true)});
  if(!result.accepted?.length)throw new Error("Delivery not accepted");
  return true;
}

// The manual inbox and worker share one durable claim. An SMTP error of uncertain
// outcome is not automatically retried, even when the process restarts.
export async function deliverTestMail(id:string,origin:string) {
  if(!gmailTestConfig()) return "gmail_not_configured" as const;
  let claimed;
  try {claimed=withLocalReservations(db=>db.claimMail(id));}
  catch(error) {if(error instanceof ReservationConflict)return "not_eligible" as const;throw error;}
  const {mail,lease}=claimed;
  try {
    await sendTestMail(mail,origin);
  } catch(error) {
    const retrySafe=typeof error==="object" && error!==null && "code" in error && error.code==="EAUTH";
    withLocalReservations(db=>db.finishMail(mail.id,lease,false,Date.now(),retrySafe));
    return retrySafe?"gmail_auth" as const:"delivery_uncertain" as const;
  }
  // If persisting success fails, the pre-existing uncertain claim prevents duplicate sends.
  withLocalReservations(db=>db.finishMail(mail.id,lease,true));
  return "sent" as const;
}
