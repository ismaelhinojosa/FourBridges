import {randomBytes} from "node:crypto";
import {productionBookingConfig} from "../../../../lib/booking-production/config";
import {createBookingHandlers} from "../../../../lib/booking-production/http";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
const handlers=createBookingHandlers();
export async function GET(){
  // GET serves only a generic shell. The signed link's fragment never goes to the server
  // or HTTP access logs. The explicit same-origin POST is the only decision action.
  try{productionBookingConfig(process.env,"processing");}catch{return new Response(null,{status:404});}
  const nonce=randomBytes(24).toString("base64");
  const script=String.raw`
(() => {
  const status=document.getElementById("status"),details=document.getElementById("details"),actions=document.getElementById("actions");
  const params=new URLSearchParams(location.hash.slice(1));
  const link={id:params.get("id"),phase:params.get("phase"),expires:Number(params.get("expires")),token:params.get("token")};
  history.replaceState(null,"",location.pathname);
  let busy=false;
  const say=value=>{status.textContent=value};
  const add=(parent,tag,text)=>{const el=document.createElement(tag);el.textContent=text;parent.append(el);return el};
  const states={pending:"Pendiente de aprobación",approved:"Horario aprobado, pendiente de verificar transferencia",confirmed:"Cita confirmada",rejected:"Solicitud rechazada",expired:"Solicitud vencida"};
  const errors={link:"El enlace venció o no es válido. Abre nuevamente el mensaje original.",conflict:"La solicitud cambió o la acción ya no está disponible.",occupied:"El horario ya está ocupado en Calendar. No se aprobó.",occupied_after_payment:"Pago registrado, pero el horario está ocupado. No se confirmó la cita. Revisa Calendar y coordina la situación manualmente.",meet_pending:"Pago registrado. Google todavía está preparando el enlace. Puedes reintentar sin crear otra cita.",meet_failed:"Pago registrado. No se pudo crear Meet. Revisa Calendar y reintenta.",confirmation_pending:"Pago registrado; confirmación pendiente. Reintenta o revisa Calendar antes de intervenir.",unavailable:"No se pudo consultar el servicio. Intenta nuevamente."};
  async function call(action,confirmed=false){
    const res=await fetch("/api/booking/manage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...link,action,confirmed}),cache:"no-store",redirect:"error"});
    return await res.json();
  }
  async function show(){
    try{
      const data=await call("inspect");
      if(!data.success){say(errors[data.code]||errors.unavailable);return;}
      details.replaceChildren();actions.replaceChildren();
      if(data.stage==="staging")add(details,"p","STAGING · Usa únicamente datos ficticios.");
      add(details,"h2",states[data.state]||"Estado de solicitud");
      add(details,"p",new Intl.DateTimeFormat("es",{dateStyle:"full",timeStyle:"short",timeZone:"Europe/Madrid"}).format(data.time)+" · Madrid · 50 minutos");
      add(details,"p",data.mode==="video"?"Google Meet":"Teléfono");
      if(data.price)add(details,"p","Importe: "+data.price+" "+data.currency);
      if(data.paymentRecorded)add(details,"p","Pago registrado. Si falta confirmar, no solicites otra transferencia.");
      if(data.canApprove)add(details,"p","Aprobar autoriza el horario y prepara las instrucciones de pago; no confirma la cita.");
      if(data.canVerify)add(details,"p",data.stage==="staging"?"Simula la comprobación del pago. No realices ninguna transferencia.":"Verifica el ingreso en la cuenta bancaria. No aceptes un comprobante como confirmación del ingreso.");
      let check;
      if(data.canVerify||data.canReject){
        const label=document.createElement("label");
        check=document.createElement("input");check.type="checkbox";
        label.append(check,document.createTextNode(data.stage==="staging"?" Confirmo que esta es una prueba sin dinero real.":data.canVerify?" He revisado la transferencia y entiendo que no debo rechazar una solicitud pagada.":" Confirmo que no hay un pago recibido que deba gestionar antes de rechazar."));
        actions.append(label);
      }
      function button(title,action,needsCheck){
        const btn=add(actions,"button",title);btn.disabled=busy;
        btn.onclick=async()=>{
          if(busy)return;
          if(needsCheck&&!check?.checked){say("Marca primero la casilla de confirmación.");return;}
          if(action==="verify"&&!data.paymentRecorded&&!window.confirm(data.stage==="staging"?"¿Confirmas la simulación del pago, sin transferir dinero?":"¿Confirmas que Four Bridges verificó el ingreso real en la cuenta bancaria?"))return;
          if(action==="reject"&&!window.confirm("¿Confirmas que quieres rechazar este horario?"))return;
          busy=true;actions.querySelectorAll("button").forEach(b=>b.disabled=true);say("Procesando…");
          try{
            const result=await call(action,!!check?.checked);
            if(result.success){say(states[result.state]||"Operación completada.");await show();}
            else{await show();say(errors[result.code]||errors.unavailable);}
          }catch{say(errors.unavailable);}
          finally{busy=false;actions.querySelectorAll("button").forEach(b=>b.disabled=false);}
        };
      }
      if(data.canApprove)button("Aprobar horario","approve",false);
      if(data.canVerify)button(data.paymentRecorded?"Reintentar confirmación":"Verificar pago y confirmar cita","verify",true);
      if(data.canReject)button("Rechazar horario","reject",true);
      if(!actions.childElementCount)say("No hay acciones pendientes para este enlace.");
      else if(!busy)say("Revisa los datos antes de continuar.");
    }catch{say(errors.unavailable);}
  }
  if(!link.token||!link.id){say("Abre el enlace completo del correo. Por seguridad, un enlace abierto no realiza ninguna acción automática.");return;}
  show();
})();`;
  return new Response(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Administración de reservas · Four Bridges</title><style>body{font:16px system-ui;background:#dcc5f5;color:#363f4f;margin:0;padding:24px}main{max-width:560px;margin:6vh auto;background:white;border:1px solid #636d7d;border-top:4px solid #c77ef7;border-radius:20px;padding:24px}h1{font-size:25px}h2{font-size:20px}small{color:#636d7d}button{display:block;width:100%;margin:12px 0;font:inherit;padding:12px;border:1px solid #363f4f;border-radius:12px;background:#d29bf5;color:#363f4f;cursor:pointer}button:hover:not(:disabled){background:#dcc5f5}button:focus-visible,input:focus-visible{outline:2px solid #363f4f;outline-offset:3px}button:disabled{opacity:.5}label{display:block;font-size:14px;line-height:1.55}#status{color:#363f4f;overflow-wrap:anywhere}</style><main><small>Four Bridges · Administración</small><h1>Revisa la solicitud</h1><section id="details"></section><p id="status" role="status" aria-live="polite">Consultando…</p><section id="actions"></section></main><script nonce="${nonce}">${script}</script></html>`,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store, private","Referrer-Policy":"strict-origin","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow","Content-Security-Policy":"default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
}
export async function POST(request:Request){return handlers.manage(request);}
