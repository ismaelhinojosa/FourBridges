type Mail = {id:string; kind:string; canPreview:boolean; subject:string; body:string; approvalUrl:string; due:number; sent:number; sending:boolean; uncertain:boolean; scheduled:boolean; canSend:boolean};
const copy={
  es:{title:"Bandeja de correos de prueba",intro:"Solo se envían mensajes a tu Gmail de prueba. Con el trabajador local activo, las nuevas solicitudes y sus recordatorios se envían automáticamente. Puedes actualizar esta bandeja para ver el estado.", missing:"Gmail no configurado. Puedes revisar los mensajes y aprobar desde esta bandeja.",send:"Enviar a mi Gmail",preview:"Enviar recordatorio de prueba ahora",sending:"Enviando…",sent:"Aceptado por Gmail",queued:"Pendiente de envío",scheduled:"Programado",uncertain:"Envío no confirmado. Revisa tu Gmail y la configuración antes de hacer otra prueba.",blocked:"Ya no corresponde enviar este mensaje",open:"Revisar solicitud",refresh:"Actualizar bandeja",empty:"Sin correos para esta solicitud anterior.",error:"No se pudo consultar la bandeja o confirmar el envío. Actualízala."},
  en:{title:"Test email inbox",intro:"Messages go only to your test Gmail. With the local worker running, new requests and reminders are automatically sent when due. Refresh this inbox to check the status.",missing:"Gmail is not configured. You can preview and approve here.",send:"Send to my Gmail",preview:"Send sample reminder now",sending:"Sending…",sent:"Accepted by Gmail",queued:"Pending delivery",scheduled:"Scheduled",uncertain:"Delivery uncertain. Check Gmail and your settings before another test.",blocked:"Message no longer applicable",open:"Review request",refresh:"Refresh inbox",empty:"No email for this older request.",error:"Could not load inbox or confirm delivery. Refresh."},
  pt:{title:"Caixa de e-mails de teste",intro:"Os e-mails vão apenas ao Gmail de teste. Com o processo local em execução, novas solicitações e lembretes são enviados automaticamente no horário. Atualize a caixa para conferir.",missing:"Gmail não configurado. Você pode ver as mensagens e aprovar aqui.",send:"Enviar ao meu Gmail",preview:"Enviar lembrete de teste agora",sending:"Enviando…",sent:"Aceito pelo Gmail",queued:"Envio pendente",scheduled:"Agendado",uncertain:"Envio incerto. Confira o Gmail e as configurações antes de outro teste.",blocked:"Mensagem não se aplica mais",open:"Revisar solicitação",refresh:"Atualizar caixa",empty:"Sem e-mails para esta solicitação anterior.",error:"Não foi possível acessar a caixa ou confirmar o envio. Atualize."}
};
export function mountTestMail(root:HTMLElement,id:string,language:keyof typeof copy,onEmpty?:()=>void) {
  const t=copy[language];
  let active=true,busy=false,configured=false,loaded=false,error=false;
  let mail:Mail[]=[];
  const add=(tag:string,value:string,parent:HTMLElement=root)=>{
    const el=document.createElement(tag);el.textContent=value;parent.append(el);return el;
  };
  const button=(label:string,action:()=>void,parent:HTMLElement=root)=>{
    const el=document.createElement("button");el.type="button";el.textContent=label;el.disabled=busy;el.onclick=action;parent.append(el);return el;
  };
  async function load(){
    try{
      const response=await fetch("/api/local-mail?id="+encodeURIComponent(id),{cache:"no-store"});
      const data=await response.json();
      if(!response.ok||!Array.isArray(data.mail))throw Error();
      if(!active)return;
      mail=data.mail;configured=data.configured===true;error=false;loaded=true;
      if(!mail.length)onEmpty?.();
    }catch{error=true;}
    if(active)draw();
  }
  async function send(item:Mail,preview=false){
    if(busy)return;
    busy=true;draw();
    try{
      const response=await fetch("/api/local-mail",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(preview?{id,action:"previewReminder"}:{id:item.id})});
      await load();
      if(!response.ok)error=true;
    }catch{error=true;}
    finally{busy=false;if(active)draw();}
  }
  function draw(){
    root.replaceChildren();
    add("strong",t.title);add("p",t.intro);
    button(t.refresh,()=>{if(!busy)void load();});
    if(error)add("p",t.error).setAttribute("role","alert");
    if(loaded&&!configured)add("p",t.missing);
    if(loaded&&!mail.length)add("p",t.empty);
    for(const item of mail){
      const section=document.createElement("details");section.className="fb-mail-message";root.append(section);
      add("summary",item.subject,section);
      const status=item.sent?t.sent:item.sending?t.sending:item.uncertain?t.uncertain:item.scheduled?t.scheduled+" · "+new Intl.DateTimeFormat(language,{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/Madrid"}).format(item.due)+" · Madrid":item.canSend?t.queued:t.blocked;
      add("small",status,section);
      add("pre",item.body,section);
      if(item.approvalUrl){
        const link=document.createElement("a");
        // Only accept the local review path, not an arbitrary external URL.
        const url=new URL(item.approvalUrl,location.origin);
        if(url.origin===location.origin && url.pathname==="/api/local-mail/approval"){
          link.href=url.href;link.target="_blank";link.rel="noopener noreferrer";link.textContent=t.open;link.className="fb-meet-link";section.append(link);
        }
      }
      if(item.canSend && configured)button(busy?t.sending:t.send,()=>void send(item),section);
      if(item.canPreview && configured)button(busy?t.sending:t.preview,()=>void send(item,true),section);
      section.open=!!item.approvalUrl || !!item.uncertain || item.kind==="reminder" || item.kind==="reminder_preview";
    }
  }
  draw();void load();
  return ()=>{active=false;root.replaceChildren();};
}
