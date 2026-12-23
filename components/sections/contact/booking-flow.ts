import { mountTestMail } from "./test-mail";
import type { Reservation } from "../../../lib/local-reservations";

const translations = {
  es: {
    title: "Seguimiento de la solicitud", demo: "Prueba interna. Crea eventos únicamente en Google Calendar de prueba. Puede enviar correos solo a tu Gmail de prueba. No realiza cobros.",
    stages: ["Solicitud recibida", "Aprobación por correo", "Transferencia verificada", "Cita confirmada"],
    pending: "La asesora revisa el horario y decide si puede atender la consulta.",
    approved: "Horario aprobado. El correo de prueba incluye instrucciones de transferencia bancaria. Importe y moneda pendientes de confirmación.",
    confirmed: "Cita de prueba creada en Google Calendar. Revisa el correo de confirmación en la bandeja.", legacy: "Confirmación de una prueba anterior. No se creó evento en Google.", retry: "Reintentar confirmación", working: "Confirmación pendiente. Reintenta para recuperar el mismo evento. No se creará un duplicado.", meet_pending: "Google todavía está generando el enlace. Reintenta en unos segundos.", meet_failed: "Google no pudo generar la conferencia. Revisa el calendario de prueba y reintenta.", occupied: "Ese horario ya está ocupado en Google Calendar.", join: "Abrir Google Meet",
    approve: "Simular aprobación por correo", decline: "Simular rechazo",
    verify: "Simular pago y crear cita de prueba", rejected: "Horario no aprobado. La asesora puede proponer otro por correo. No se solicita ningún pago.",
    reminder: "Recordatorio de prueba · 1 hora antes",
    video: "La confirmación incluiría el enlace de Google Meet.", phone: "La confirmación indicaría que la consulta será por teléfono.",
    refresh: "Actualizar solicitudes", empty: "Todavía no hay solicitudes de cita guardadas.", error: "No se pudo completar la operación. Actualiza la lista e inténtalo de nuevo.", statuses: ["Pendiente", "Aprobada · pendiente de pago", "Confirmada", "Rechazada"], local: "Base de datos local · usa un nombre ficticio; no se guardan correos, teléfonos ni mensajes.", manual: "Si se necesita cambiar la fecha, la asesora coordina el cambio por correo.",
  },
  pt: {
    title: "Acompanhamento da solicitação", demo: "Teste interno. Cria eventos apenas no Google Calendar de teste. Envia e-mails apenas ao Gmail de teste, sem cobranças.",
    stages: ["Solicitação recebida", "Aprovação por e-mail", "Transferência verificada", "Consulta confirmada"],
    pending: "A consultora analisa a disponibilidade e decide se pode atender.",
    approved: "E-mail de aprovação simulado. O cliente receberia instruções de transferência bancária. Valor e moeda a confirmar.",
    confirmed: "Consulta de teste criada no Google Calendar. Confira o e-mail na caixa de teste.", legacy: "Confirmação de teste anterior. Nenhum evento criado no Google.", retry: "Tentar confirmar novamente", working: "Confirmação pendente. Tente novamente para recuperar o mesmo evento sem duplicá-lo.", meet_pending: "O Google ainda está gerando o link. Tente novamente em alguns segundos.", meet_failed: "O Google não conseguiu gerar a conferência. Confira o calendário de teste e tente novamente.", occupied: "Esse horário está ocupado no Google Calendar.", join: "Abrir Google Meet",
    approve: "Simular aprovação por e-mail", decline: "Simular recusa",
    verify: "Simular pagamento e criar consulta de teste", rejected: "Horário não aprovado. A consultora pode sugerir outro por e-mail. Nenhum pagamento solicitado.",
    reminder: "Lembrete de teste · 1 hora antes",
    video: "A confirmação incluiria o link do Google Meet.", phone: "A confirmação informaria que a consulta será por telefone.",
    refresh: "Atualizar solicitações", empty: "Ainda não há solicitações de consulta salvas.", error: "Não foi possível concluir a operação. Atualize a lista e tente novamente.", statuses: ["Pendente", "Aprovada · pagamento pendente", "Confirmada", "Recusada"], local: "Banco de dados local · use um nome fictício; não são salvos e-mails, telefones nem mensagens.", manual: "Caso seja necessário mudar a data, a consultora fará a alteração por e-mail.",
  },
  en: {
    title: "Request progress", demo: "Internal test. Events are created only in the test Google Calendar. Emails only go to your test Gmail; no payments.",
    stages: ["Request received", "Email approval", "Transfer verified", "Appointment confirmed"],
    pending: "The advisor reviews the proposed time and decides whether to approve.",
    approved: "Simulated approval email. The client would receive bank transfer instructions. Price and currency are yet to be confirmed.",
    confirmed: "Test appointment created in Google Calendar. Check the confirmation in the test inbox.", legacy: "Confirmation from an older test. No Google event was created.", retry: "Retry confirmation", working: "Confirmation pending. Retry to recover the same event without creating a duplicate.", meet_pending: "Google is still generating the link. Try again in a few seconds.", meet_failed: "Google could not generate the conference. Check the test calendar and retry.", occupied: "That time is taken in Google Calendar.", join: "Open Google Meet",
    approve: "Simulate email approval", decline: "Simulate decline",
    verify: "Simulate payment and create test appointment", rejected: "Time not approved. The advisor can suggest another time by email. No payment requested.",
    reminder: "Test reminder · 1 hour before",
    video: "The confirmation would include a Google Meet link.", phone: "The confirmation would indicate a phone consultation.",
    refresh: "Refresh requests", empty: "No appointment requests saved yet.", error: "Could not complete the operation. Refresh and try again.", statuses: ["Pending", "Approved · awaiting payment", "Confirmed", "Declined"], local: "Local database · use a fictional name; no email addresses, phone numbers or messages stored.", manual: "If rescheduling is needed, the advisor coordinates the change by email.",
  },
};

export function mountBookingFlow(root: HTMLElement, locale: string, preferredId: string | null) {
  const language = locale === "pt" || locale === "en" ? locale : "es";
  const t = translations[language];
  const format = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Madrid" });
  let selected = preferredId;
  let records: Reservation[] = [];
  let active = true;
  let busy = false;
  let error = false;
  let errorCode = "";
  let disposeMail: (()=>void) | undefined;
  function append(tag: string, content: string, parent = root) {
    const item = document.createElement(tag);
    item.textContent = content;
    parent.append(item);
    return item;
  }
  function button(label: string, action: () => void, parent: HTMLElement, primary = false) {
    const item = document.createElement("button");
    item.type = "button";
    item.textContent = label;
    if (primary) item.className = "fb-confirm";
    item.disabled = busy;
    item.onclick = action;
    parent.append(item);
    return item;
  }
  async function load() {
    try {
      const response = await fetch("/api/local-reservations", { cache: "no-store" });
      const json = await response.json();
      if (!response.ok || !Array.isArray(json.reservations)) throw new Error();
      if (!active) return;
      records = json.reservations;
      if (!records.some(r => r.id === selected)) selected = records[0]?.id ?? null;
      error = false;
      errorCode = "";
    } catch { error = true; }
    if (active) draw();
  }
  async function transition(action: string) {
    if (busy || !selected) return;
    busy = true;
    draw();
    try {
      const response = await fetch("/api/local-reservations", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selected, action }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(()=>({}));
        await load();
        errorCode = typeof payload.code === "string" ? payload.code : "";
        throw new Error();
      }
      await load();
      window.dispatchEvent(new Event("fourbridges:reservations-changed"));
    } catch { error = true; }
    finally { busy = false; if (active) draw(true); }
  }
  function draw(focus = false) {
    disposeMail?.(); disposeMail=undefined;
    root.replaceChildren();
    const heading = append("strong", t.title);
    heading.tabIndex = -1;
    if (focus) heading.focus({ preventScroll: true });
    append("small", t.demo);
    append("small", t.local);
    const refresh = document.createElement("div");
    root.append(refresh);
    button(t.refresh, () => { if (!busy) void load(); }, refresh);
    if (error) {
      const message = append("p", errorCode === "meet_pending" ? t.meet_pending : errorCode === "meet_failed" ? t.meet_failed : errorCode === "occupied" ? t.occupied : t.error);
      message.setAttribute("role", "alert");
    }
    if (!records.length) { if (!error) append("p", t.empty); return; }
    const chooser = document.createElement("select");
    chooser.className = "fb-reservation-select";
    chooser.setAttribute("aria-label", t.title);
    chooser.disabled = busy;
    for (const record of records) {
      const option = document.createElement("option");
      option.value = record.id;
      const status = ["pending", "approved", "confirmed", "rejected"].indexOf(record.state);
      option.textContent = record.id.slice(0,8) + " · " + format.format(record.time) + " · " + t.statuses[status];
      option.selected = selected === record.id;
      chooser.append(option);
    }
    chooser.onchange = () => { selected = chooser.value; draw(); root.querySelector("select")?.focus(); };
    root.append(chooser);
    const record = records.find(r => r.id === selected);
    if (!record) return;
    const { state } = record;
    append("p", format.format(record.time) + " · Europe/Madrid · 50 min · " + (record.mode === "video" ? "Google Meet" : language === "en" ? "Phone" : language === "pt" ? "Telefone" : "Teléfono"));
    const list = document.createElement("ol");
    list.className = "fb-flow-steps";
    root.append(list);
    const reached = state === "confirmed" ? 3 : state === "approved" ? 1 : 0;
    for (const [i, label] of t.stages.entries()) {
      const row = append("li", label, list);
      if (i <= reached) row.dataset.complete = "true";
    }
    append("p", state === "pending" ? t.pending : state === "approved" ? t.approved : state === "confirmed" ? (record.calendarEventId ? t.confirmed : t.legacy) : t.rejected);
    const actions = document.createElement("div");
    root.append(actions);
    // New requests are approved through their email link. Older requests can still use the legacy controls.
    if (state === "pending") {
      const legacy = document.createElement("div");
      actions.append(legacy);
      legacy.hidden=true;
      button(t.approve,()=>void transition("approve"),legacy,true);
      button(t.decline,()=>void transition("reject"),legacy);
      const inbox=document.createElement("section");
      inbox.className="fb-mail-inbox";
      root.append(inbox);
      disposeMail=mountTestMail(inbox,record.id,language,()=>{legacy.hidden=false;});
    } else {
      const inbox=document.createElement("section");
      inbox.className="fb-mail-inbox";
      root.append(inbox);
      disposeMail=mountTestMail(inbox,record.id,language);
    }
    if (state === "approved") {
      if (record.confirmationPending) append("p", t.working);
      button(record.confirmationPending ? t.retry : t.verify, () => void transition("verify"), actions, true);
    }
    if (state === "approved" && !record.confirmationPending) button(t.decline, () => void transition("reject"), actions);
    if (state === "confirmed") {
      if (record.mode === "video" && record.meetUrl && /^https:\/\/meet\.google\.com\/[a-z0-9-]+$/i.test(record.meetUrl)) {
        const link=document.createElement("a");
        link.href=record.meetUrl;
        link.target="_blank";
        link.rel="noopener noreferrer";
        link.textContent=t.join;
        link.className="fb-meet-link";
        root.append(link);
      } else if (record.mode === "phone") append("p", t.phone);
      else if (!record.calendarEventId) append("p", t.video);
      append("p", t.reminder + " · " + format.format(record.time - 3600000));
      append("p", t.manual);
    }
  }
  draw();
  void load();
  const changed = () => { if (!busy) void load(); };
  window.addEventListener("fourbridges:reservations-changed", changed);
  return () => { active = false; window.removeEventListener("fourbridges:reservations-changed", changed); disposeMail?.(); root.replaceChildren(); };
}
