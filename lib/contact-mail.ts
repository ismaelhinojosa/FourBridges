// A plain enquiry is independent of appointments, payment and calendar.
export type ContactData = {name:string;email:string;phone:string;subject:string;message:string};
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
export function contactMessage(data:ContactData,test=false) {
  const title="Nueva consulta sin horario";
  const rows=[["Nombre",data.name],["Correo electrónico",data.email],["Teléfono",data.phone||"—"],["Asunto",data.subject]];
  const description="Consulta de contacto. No se solicitó un horario ni se reservó una cita.";
  const notice=test?"PRUEBA INTERNA · Datos ficticios. Enviado únicamente al correo de prueba configurado.":"";
  const subject=(test?"[PRUEBA] ":"")+"Four Bridges · "+(test?"Consulta sin horario · ":"")+data.subject;
  const text=[notice,title,description,...rows.map(([key,value])=>key+": "+value),"","Mensaje:",data.message].filter(x=>x!=="").join("\n");
  const html=`<!doctype html><html lang="es"><body style="margin:0;background:#dcc5f5;color:#363f4f;font-family:Arial,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #d29bf5;border-radius:16px"><tr><td style="padding:24px;border-bottom:3px solid #c77ef7"><strong style="letter-spacing:2px;color:#363f4f">FOUR BRIDGES</strong><div style="font-size:11px;color:#636d7d;margin-top:5px">ASSESSORIA INTERNACIONAL</div></td></tr><tr><td style="padding:24px">${notice?`<p style="font-size:12px;color:#363f4f;font-weight:bold">${escape(notice)}</p>`:""}<h1 style="font-size:23px;margin:0 0 16px">${escape(title)}</h1><p style="line-height:1.6">${escape(description)}</p>${rows.map(([key,value])=>`<p style="line-height:1.6;overflow-wrap:anywhere"><strong>${escape(key)}:</strong> ${escape(value)}</p>`).join("")}<p><strong>Mensaje:</strong></p><p style="white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.6">${escape(data.message)}</p></td></tr></table></td></tr></table></body></html>`;
  return {subject,text,html};
}
