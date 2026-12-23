"use client";

import { useLocale, useTranslations } from "next-intl";
import { mountSchedule, type Selection } from "./schedule";
import { mountBookingFlow } from "./booking-flow";
import { useBookingChallenge } from "./use-booking-challenge";
import "./schedule.css";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Card from "@/components/ui/Card";
import Heading from "@/components/ui/Heading";

const copy = {
  es: {
    conflict: "Ese horario ya está ocupado en Google Calendar o en las solicitudes de prueba. Selecciona otro.", saved: "Solicitud guardada en la base de datos local. Revisa la bandeja de prueba para ver el estado de los correos. No se reservó una cita real.",
    includes: "Horario solicitado", checked: "Simulación pendiente de aprobación. Sin pago, correo ni reserva real",
    title: "Solicita una consulta", info: "El equipo te responderá por correo para acordar la cita. El envío no reserva una fecha.",
    preview: "Prueba local · Usa solo datos ficticios. Los correos de prueba llegan únicamente a tu Gmail configurado.", run: "Probar solicitud",
    done: "Prueba correcta. Los datos pasaron la validación. No se envió ningún correo ni se reservó una cita.",
    optional: "opcional", invalid: "Revisa los campos. Usa un correo válido y evita dejar solo espacios.",
    success: "Consulta enviada. El equipo te responderá por correo. No se reservó una cita.",
    contactTestSent:"Consulta de prueba enviada a tu Gmail. No se reservó una cita ni se solicitó un pago.",
    contactUncertain:"No se pudo confirmar el envío de prueba. Revisa tu Gmail antes de volver a intentarlo.",
  },
  pt: {
    conflict: "Esse horário já está ocupado no Google Calendar ou nas solicitações de teste. Escolha outro.", saved: "Solicitação salva no banco local. Confira os e-mails na caixa de teste. Nenhuma consulta real reservada.",
    includes: "Horário solicitado", checked: "Simulação pendente de aprovação. Sem pagamento, e-mail ou reserva real",
    title: "Solicite uma consulta", info: "A equipe entrará em contato por e-mail para combinar a data. O envio não reserva um horário.",
    preview: "Teste local · Use apenas dados fictícios. Os e-mails de teste vão somente ao seu Gmail configurado.", run: "Testar solicitação",
    done: "Teste concluído. Dados validados. Nenhum e-mail enviado ou horário reservado.",
    optional: "opcional", invalid: "Confira os campos. Use um e-mail válido e evite preencher apenas com espaços.",
    success: "Consulta enviada. A equipe responderá por e-mail. Nenhum horário foi reservado.",
    contactTestSent:"Consulta de teste enviada ao seu Gmail. Nenhuma consulta foi agendada nem foi solicitado pagamento.",
    contactUncertain:"Não foi possível confirmar o envio de teste. Confira seu Gmail antes de tentar novamente.",
  },
  en: {
    conflict: "That time is taken in Google Calendar or the test requests. Choose another.", saved: "Request saved in the local database. Check the test inbox for email status. No real appointment booked.",
    includes: "Requested time", checked: "Simulation pending approval. No payment, email or real booking",
    title: "Request a consultation", info: "The team will contact you by email to arrange a time. Sending a request does not book an appointment.",
    preview: "Local test · Use fictional data only. Test emails go only to your configured Gmail.", run: "Test request",
    done: "Test passed. Your details were validated. No email was sent or appointment booked.",
    optional: "optional", invalid: "Check the fields. Use a valid email address and avoid entering only spaces.",
    success: "Enquiry sent. The team will reply by email. No appointment was booked.",
    contactTestSent:"Test enquiry sent to your Gmail. No appointment was booked and no payment was requested.",
    contactUncertain:"Test delivery could not be confirmed. Check your Gmail before trying again.",
  },
};

const fields = [
  ["name", "text", 100, "name"], ["email", "email", 254, "email"],
  ["phone", "tel", 32, "tel"], ["subject", "text", 150, "off"],
] as const;
const style = "mt-2 block w-full rounded-2xl border border-[#cdc7d5] bg-white px-4 py-3 font-normal focus:outline-2 focus:outline-[#753ca6]";
const preview = process.env.NODE_ENV === "development";

type ContactProps = {
  initialSubject?: string;
  initialMessage?: string;
  onMessageEdit?: (value: string) => void;
};

export default function ContactForm({
  initialSubject = "", initialMessage = "", onMessageEdit,
}: ContactProps = {}) {
  const t = useTranslations("contact");
  const locale = useLocale();
  const c = copy[locale as keyof typeof copy] ?? copy.en;
  const [slot, setSlot] = useState<Selection | null>(null);
  const [publicBooking,setPublicBooking]=useState<{siteKey:string;stage:"live"|"staging"}|null>(null);
  useEffect(()=>{
    if(preview)return;
    let active=true;
    void fetch("/api/booking/config",{cache:"no-store"}).then(r=>r.json()).then(data=>{
      if(active&&data.enabled===true&&typeof data.siteKey==="string"&&(data.stage==="live"||data.stage==="staging"))
        setPublicBooking({siteKey:data.siteKey,stage:data.stage});
    }).catch(()=>{/* existing contact stays available */});
    return ()=>{active=false;};
  },[]);
  const production=!!publicBooking;
  const scheduleEnabled=preview||production;
  const challenge=useBookingChallenge(publicBooking?.siteKey,locale,production&&!!slot);
  const requestId=useRef<{id:string;fingerprint:string}|null>(null);
  const bookingCopy=locale==="es"?{calendar:"Elegir horario (opcional)",captcha:"Completa la verificación para solicitar la cita.",captchaError:"No se pudo cargar la verificación. Intenta nuevamente o envía una consulta sin horario.",retry:"Reintentar",rate:"Se alcanzó el límite de solicitudes. Intenta más tarde o contacta al equipo.",received:"Solicitud recibida. La asesora debe aprobar el horario, luego verificar el pago. No tienes una cita confirmada todavía.",staging:"Prueba interna: usa únicamente datos ficticios.",privacy:"No incluyas pasaportes, documentos ni datos sensibles en el mensaje."}:
    locale==="pt"?{calendar:"Escolher horário (opcional)",captcha:"Complete a verificação para solicitar a consulta.",captchaError:"Não foi possível carregar a verificação. Tente novamente ou envie sua consulta sem horário.",retry:"Tentar novamente",rate:"Limite de solicitações atingido. Tente mais tarde ou entre em contato.",received:"Solicitação recebida. A consultora deve aprovar o horário e verificar o pagamento. A consulta ainda não está confirmada.",staging:"Teste interno: use apenas dados fictícios.",privacy:"Não inclua passaportes, documentos ou dados sensíveis."}:
    {calendar:"Choose a time (optional)",captcha:"Complete verification to request an appointment.",captchaError:"Verification could not load. Try again or send an enquiry without a time.",retry:"Retry",rate:"Request limit reached. Try later or contact the team.",received:"Request received. The advisor must approve the time and verify payment. Your appointment is not confirmed yet.",staging:"Internal test: use fictional data only.",privacy:"Do not include passports, documents or sensitive details."};
  const calendar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scheduleEnabled && calendar.current) return mountSchedule(calendar.current, locale, item => {
      setSlot(item);
    }, production);
  }, [locale,scheduleEnabled,production]);
  const [reservationId, setReservationId] = useState<string | null>(null);
  const busy = useRef(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<"done" | "saved" | "conflict" | "success" | "invalid" | "error" | "received" | "captcha" | "rate" | "contactTestSent" | "contactUncertain" | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    formData.delete("cf-turnstile-response");
    const data = Object.fromEntries(formData);
    if(production&&slot&&!challenge.token){setResult("captcha");return;}
    busy.current = true;
    setLoading(true);
    setResult(null);
    try {
      const requesting=production&&!!slot;
      let payload:object=preview&&slot?{...data,appointment:{time:slot.time,mode:slot.mode,duration:slot.duration}}:data;
      if(requesting&&slot){
        const base={...data,time:slot.time,mode:slot.mode,duration:slot.duration,language:locale};
        const fingerprint=JSON.stringify(base);
        if(requestId.current?.fingerprint!==fingerprint)requestId.current={fingerprint,id:crypto.randomUUID()};
        payload={...base,id:requestId.current?.id,challenge:challenge.token};
      }
      const response = await fetch(requesting?"/api/booking/request":"/api/contact", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await response.json();
      if (!response.ok || json.success !== true) {
        setResult(json.code==="contact_delivery_uncertain"?"contactUncertain":response.status === 400 ? "invalid" : response.status === 409 ? "conflict" : response.status===429?"rate":json.code==="captcha"?"captcha":"error");
        if (response.status === 409) { requestId.current=null; window.dispatchEvent(new Event("fourbridges:reservations-changed")); }
      } else if (requesting) {
        form.reset();
        requestId.current=null;
        setSlot(null);
        window.dispatchEvent(new Event("fourbridges:booking-reset"));
        window.dispatchEvent(new Event("fourbridges:reservations-changed"));
        setResult("received");
      } else if (json.preview) {
        if (json.reservation?.id) {
          setReservationId(json.reservation.id);
          setResult("saved");
          window.dispatchEvent(new Event("fourbridges:reservations-changed"));
        } else if(json.testContactSent===true){
          form.reset();
          setResult("contactTestSent");
        } else setResult("done");
      } else {
        form.reset();
        setResult("success");
      }
    } catch {
      setResult("error");
    } finally {
      if(production&&slot)challenge.reset();
      busy.current = false;
      setLoading(false);
    }
  }

  const workflow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (preview && workflow.current) {
      return mountBookingFlow(workflow.current, locale, reservationId);
    }
  }, [reservationId, locale]);

  const failed = result === "invalid" || result === "error" || result === "conflict" || result==="captcha" || result==="rate" || result==="contactUncertain";
  return (
    <Card>
      <Heading level={3}>{c.title}</Heading>
      <p className="mt-4 text-slate-700">{c.info}</p>
      {preview && <p className="mt-4 rounded-xl bg-purple-50 p-3 text-purple-900">{c.preview}</p>}
      {production&&publicBooking?.stage==="staging"&&<p className="mt-4 rounded-xl bg-purple-50 p-3 text-purple-900">{bookingCopy.staging}</p>}
      {scheduleEnabled && <details className="fb-sim">
        <summary>{preview?(locale === "es" ? "Probar calendario de citas" : locale === "pt" ? "Testar calendário de consultas" : "Try appointment calendar"):bookingCopy.calendar}</summary>
        <div inert={loading} ref={calendar} className="fb-schedule" />
      </details>}
      <form method="post" onSubmit={submit} onInput={() => setResult(null)} aria-busy={loading}>
        <fieldset disabled={loading} className="mt-6 grid min-w-0 gap-5 sm:grid-cols-2">
          {fields.map(([name, type, limit, auto]) => (
            <label key={name} className={name === "subject" || name === "phone" ? "min-w-0 text-sm font-medium sm:col-span-2" : "min-w-0 text-sm font-medium"}>
              {t(name)} {name === "phone" && slot?.mode !== "phone" && "(" + c.optional + ")"}
              <input name={name} type={type} required={name !== "phone" || slot?.mode === "phone"} autoComplete={auto}
                defaultValue={name === "subject" ? initialSubject : undefined}
                placeholder={t(`${name}Placeholder`)} maxLength={limit} className={style} />
            </label>
          ))}
          <label className="text-sm font-medium sm:col-span-2">
            {t("message")}
            <textarea name="message" rows={5} required maxLength={3000}
              defaultValue={initialMessage} onChange={event => onMessageEdit?.(event.currentTarget.value)}
              placeholder={t("messagePlaceholder")} className={style} />
          </label>
          {production&&slot&&<p className="text-sm text-slate-600 sm:col-span-2">{bookingCopy.privacy}</p>}
          {scheduleEnabled && slot && <p className="rounded-xl bg-purple-50 p-3 text-sm text-purple-950 sm:col-span-2">
            {c.includes} · {slot.label}
          </p>}
          {production&&slot&&<div className="min-w-0 overflow-hidden sm:col-span-2">
            <p className="mb-2 text-sm text-slate-700">{challenge.failed?bookingCopy.captchaError:bookingCopy.captcha}</p>
            <div ref={challenge.root} />
            {challenge.failed&&<button type="button" onClick={challenge.retry} className="mt-2 text-purple-800 underline">{bookingCopy.retry}</button>}
          </div>}
          <button type="submit" className="w-fit rounded-full bg-[#753ca6] px-6 py-3 font-medium text-white hover:bg-[#57287f] disabled:opacity-60 sm:col-span-2">
            {loading ? t("sending") : preview ? c.run : t("submit")}
          </button>
        </fieldset>
        <div role="status" aria-live="polite">
          {result && <p className={failed ? "mt-4 rounded-xl bg-red-50 p-4 text-red-800" : "mt-4 rounded-xl bg-green-50 p-4 text-green-900"}>
            {result === "error" ? t("error") : result === "received" ? bookingCopy.received : result === "captcha" ? bookingCopy.captcha : result === "rate" ? bookingCopy.rate : result === "done" && slot ? c.checked + " · " + slot.label : c[result]}
          </p>}
        </div>
      </form>
      {preview && <details className="fb-sim" open={reservationId ? true : undefined}>
        <summary>{locale === "es" ? "Solicitudes guardadas · Gestión de prueba" : locale === "pt" ? "Solicitações salvas · Gestão de teste" : "Saved requests · Test management"}</summary>
        <div ref={workflow} className="fb-schedule" />
      </details>}
    </Card>
  );
}
