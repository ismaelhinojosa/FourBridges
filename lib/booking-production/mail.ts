import nodemailer from "nodemailer";
import {adminLink} from "./action-links";
import type {productionBookingConfig} from "./config";
import type {createBookingStore} from "./store";
type Config=ReturnType<typeof productionBookingConfig>;
type Kind="receipt"|"review"|"payment"|"payment_review"|"rejected"|"expired"|"confirmation"|"reminder";
type Reservation={id:string;calendar_id?:string|null;event_id?:string|null;start_ms:number;expires_ms:number;mode:"video"|"phone";name:string;email:string;phone:string;subject:string;message:string;language:"es"|"en"|"pt";meet_url?:string|null};
type Job={id:string;kind:Kind;lease:string};
const safe=(value:string)=>value.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
const words={
 es:{receipt:"Recibimos tu solicitud",pending:"Revisaremos la disponibilidad. Aún no hay una cita confirmada.",payment:"Horario aprobado · instrucciones de pago",pay:"Realiza la transferencia únicamente después de revisar estas instrucciones. La cita se confirma cuando la asesora verifique el pago.",deadline:"Plazo de pago",rejected:"Solicitud no aprobada",reject:"No pudimos aprobar el horario. Contáctanos para coordinar otro.",expired:"Solicitud vencida",expire:"El plazo terminó. Si ya realizaste una transferencia, comunícate con Four Bridges antes de solicitar otra cita.",confirmation:"Consulta confirmada",confirm:"El pago fue verificado y tu consulta está confirmada.",reminder:"Recordatorio de consulta",remind:"Te recordamos tu consulta programada.",meet:"Abrir Google Meet",phone:"Teléfono",reschedule:"Si necesitas cambiar la fecha, comunícate con el equipo.",amount:"Importe"},
 en:{receipt:"We received your request",pending:"We will review availability. Your appointment is not confirmed yet.",payment:"Time approved · payment instructions",pay:"Make the bank transfer only after reviewing these instructions. The appointment is confirmed after the advisor verifies payment.",deadline:"Payment deadline",rejected:"Request not approved",reject:"We could not approve the requested time. Contact us to arrange another.",expired:"Request expired",expire:"The deadline has passed. If you already transferred funds, contact Four Bridges before requesting another appointment.",confirmation:"Consultation confirmed",confirm:"Payment was verified and your consultation is confirmed.",reminder:"Consultation reminder",remind:"A reminder of your scheduled consultation.",meet:"Open Google Meet",phone:"Phone",reschedule:"If you need to change the date, contact our team.",amount:"Amount"},
 pt:{receipt:"Recebemos sua solicitação",pending:"Vamos analisar a disponibilidade. A consulta ainda não está confirmada.",payment:"Horário aprovado · instruções de pagamento",pay:"Faça a transferência apenas depois de conferir estas instruções. A consulta será confirmada após a verificação do pagamento.",deadline:"Prazo para pagamento",rejected:"Solicitação não aprovada",reject:"Não foi possível aprovar o horário solicitado. Contate-nos para combinar outro.",expired:"Solicitação expirada",expire:"O prazo terminou. Caso já tenha feito uma transferência, fale com a Four Bridges antes de solicitar outra consulta.",confirmation:"Consulta confirmada",confirm:"O pagamento foi verificado e sua consulta está confirmada.",reminder:"Lembrete de consulta",remind:"Lembramos da sua consulta agendada.",meet:"Abrir Google Meet",phone:"Telefone",reschedule:"Se precisar alterar a data, entre em contato com a equipe.",amount:"Valor"}
};
const kinds=new Set(["receipt","review","payment","payment_review","rejected","expired","confirmation","reminder"]);

export function productionMail(job:Job,r:Reservation,c:Config){
  if(!kinds.has(job.kind)||!["es","en","pt"].includes(r.language)||!Number.isSafeInteger(r.start_ms))throw Error("Invalid mail job");
  const t=words[r.language],admin=job.kind==="review"||job.kind==="payment_review";
  const format=new Intl.DateTimeFormat(admin?"es":r.language,{dateStyle:"full",timeStyle:"short",timeZone:"Europe/Madrid"});
  const when=format.format(r.start_ms)+" · Europe/Madrid · 50 min";
  let title:string,paragraphs:string[]=[],href="",action="";
  if(job.kind==="review"){
    title="Nueva solicitud de consulta";
    paragraphs=["Revisa el horario y decide si puedes atenderlo.","Cliente: "+r.name+" · "+r.email+(r.phone?" · "+r.phone:""),r.subject,r.message];
    href=adminLink(c.origin,c.actionSecret,r.id,"review",r.expires_ms);
    action="Revisar solicitud";
  }else if(job.kind==="payment_review"){
    title="Verificar transferencia";
    paragraphs=["El horario fue aprobado. Confirma la recepción real de la transferencia antes de verificar el pago.","Cliente: "+r.name+" · "+r.email,"Importe: "+c.price+" "+c.currency];
    // DB still checks the payment deadline for a new verification; this link also
    // permits recovery of a previously verified payment / ambiguous event.
    href=adminLink(c.origin,c.actionSecret,r.id,"payment",r.start_ms+86400000);
    action="Revisar pago";
  }else{
    title=t[job.kind];
    switch(job.kind){
      case "receipt":paragraphs=[t.pending];break;
      case "payment":paragraphs=[t.pay,t.amount+": "+c.price+" "+c.currency,c.transferInstructions,t.deadline+": "+format.format(r.expires_ms)+" · Europe/Madrid"];break;
      case "rejected":paragraphs=[t.reject];break;
      case "expired":paragraphs=[t.expire];break;
      case "confirmation":case "reminder":
        paragraphs=[job.kind==="confirmation"?t.confirm:t.remind,t.reschedule];
        if(r.mode==="video"){
          if(!r.meet_url||!/^https:\/\/meet\.google\.com\/[a-z0-9-]+$/i.test(r.meet_url))throw Error("Missing meeting link");
          href=r.meet_url;action=t.meet;
        }
        break;
    }
  }
  paragraphs.unshift(when+" · "+(r.mode==="video"?"Google Meet":admin?"Teléfono":t.phone));
  if(!admin){
    const greeting=r.language==="en"?"Hello, ":r.language==="pt"?"Olá, ":"Hola, ";
    paragraphs.unshift(greeting+r.name+(r.language==="es"?":":","));
  }
  const html=`<!doctype html><html lang="${admin?"es":r.language}"><body style="margin:0;background:#dcc5f5;font-family:Arial,sans-serif;color:#363f4f"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #d29bf5;border-radius:16px"><tr><td style="padding:24px;border-bottom:3px solid #c77ef7"><strong style="letter-spacing:2px;color:#363f4f">FOUR BRIDGES</strong><div style="font-size:11px;color:#636d7d;margin-top:5px">ASSESSORIA INTERNACIONAL</div></td></tr><tr><td style="padding:24px"><h1 style="font-size:23px;margin:0 0 18px">${safe(title)}</h1>${paragraphs.map(x=>`<p style="font-size:15px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere">${safe(x)}</p>`).join("")}${href?`<p><a style="display:inline-block;background:#d29bf5;color:#363f4f;padding:13px 20px;text-decoration:none;border-radius:8px" href="${safe(href)}">${safe(action)}</a></p>`:""}</td></tr></table></td></tr></table></body></html>`;
  return {from:c.smtp.from,to:c.stage==="staging"?c.testEmail:admin?c.adminEmail:r.email,subject:(c.stage==="staging"?"[STAGING] ":"")+"Four Bridges · "+title,text:paragraphs.join("\n\n")+(href?"\n\n"+action+": "+href:""),html,messageId:"<fb-"+job.id+"@"+new URL(c.origin).hostname+">"};
}
export async function processProductionMail(store:ReturnType<typeof createBookingStore>,c:Config,checkEvent:(r:Reservation)=>Promise<boolean>){
  const claimed=await store.rpc({op:"claim_mail"});
  if(!claimed.ok)throw Error("Mail queue unavailable");
  if(!claimed.job)return "idle";
  const job=claimed.job as Job,r=claimed.reservation as Reservation;
  let outcome:"sent"|"uncertain"|"retry_safe"="uncertain";
  if(job.kind==="reminder"||job.kind==="confirmation"){
    // Never send a stale meeting time/link after an advisor manually moves or deletes
    // the event. An unavailable Calendar check is safe to retry (SMTP not contacted).
    let current:boolean;
    try{current=await checkEvent(r);}catch{
      const done=await store.rpc({op:"finish_mail",id:job.id,lease:job.lease,outcome:"retry_safe"});
      if(!done.ok)throw Error("Mail outcome not persisted");return "retry_safe";
    }
    if(!current){
      const done=await store.rpc({op:"finish_mail",id:job.id,lease:job.lease,outcome:"uncertain"});
      if(!done.ok)throw Error("Mail outcome not persisted");return "calendar_review";
    }
  }
  try{
    const transport=nodemailer.createTransport({host:c.smtp.host,port:c.smtp.port,secure:c.smtp.port===465,requireTLS:c.smtp.port===587,
      auth:{user:c.smtp.user,pass:c.smtp.pass},connectionTimeout:15000,greetingTimeout:15000,socketTimeout:25000});
    const result=await transport.sendMail(productionMail(job,r,c));
    if(result.accepted?.length)outcome="sent";
  }catch(error){
    if(typeof error==="object"&&error!==null&&"code" in error&&error.code==="EAUTH")outcome="retry_safe";
  }
  const result=await store.rpc({op:"finish_mail",id:job.id,lease:job.lease,outcome});
  if(!result.ok)throw Error("Mail outcome not persisted");
  return outcome;
}
