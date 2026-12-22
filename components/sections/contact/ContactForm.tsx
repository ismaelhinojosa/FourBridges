"use client";

import { useLocale, useTranslations } from "next-intl";
import { mountSchedule } from "./schedule";
import "./schedule.css";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Card from "@/components/ui/Card";
import Heading from "@/components/ui/Heading";

const copy = {
  es: {
    title: "Solicita una consulta", info: "El equipo te responderá por correo para acordar la cita. El envío no reserva una fecha.",
    preview: "Prueba local · No se enviará ningún correo.", run: "Probar solicitud",
    done: "Prueba correcta. Los datos pasaron la validación. No se envió ningún correo ni se reservó una cita.",
    optional: "opcional", invalid: "Revisa los campos. Usa un correo válido y evita dejar solo espacios.",
    success: "Solicitud enviada. La fecha queda pendiente de confirmación por el equipo.",
  },
  pt: {
    title: "Solicite uma consulta", info: "A equipe entrará em contato por e-mail para combinar a data. O envio não reserva um horário.",
    preview: "Teste local · Nenhum e-mail será enviado.", run: "Testar solicitação",
    done: "Teste concluído. Dados validados. Nenhum e-mail enviado ou horário reservado.",
    optional: "opcional", invalid: "Confira os campos. Use um e-mail válido e evite preencher apenas com espaços.",
    success: "Solicitação enviada. A equipe ainda precisa confirmar a data.",
  },
  en: {
    title: "Request a consultation", info: "The team will contact you by email to arrange a time. Sending a request does not book an appointment.",
    preview: "Local test · No email will be sent.", run: "Test request",
    done: "Test passed. Your details were validated. No email was sent or appointment booked.",
    optional: "optional", invalid: "Check the fields. Use a valid email address and avoid entering only spaces.",
    success: "Request sent. The team still needs to confirm a date.",
  },
};

const fields = [
  ["name", "text", 100, "name"], ["email", "email", 254, "email"],
  ["phone", "tel", 32, "tel"], ["subject", "text", 150, "off"],
] as const;
const style = "mt-2 block w-full rounded-2xl border border-[#cdc7d5] bg-white px-4 py-3 font-normal focus:outline-2 focus:outline-[#753ca6]";
const preview = process.env.NODE_ENV !== "production";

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
  const calendar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (preview && calendar.current) return mountSchedule(calendar.current, locale);
  }, [locale]);
  const busy = useRef(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<"done" | "success" | "invalid" | "error" | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    busy.current = true;
    setLoading(true);
    setResult(null);
    try {
      const response = await fetch("/api/contact", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = await response.json();
      if (!response.ok || json.success !== true) {
        setResult(response.status === 400 ? "invalid" : "error");
      } else if (json.preview) {
        setResult("done");
      } else {
        form.reset();
        setResult("success");
      }
    } catch {
      setResult("error");
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }

  const failed = result === "invalid" || result === "error";
  return (
    <Card>
      <Heading level={3}>{c.title}</Heading>
      <p className="mt-4 text-slate-700">{c.info}</p>
      {preview && <p className="mt-4 rounded-xl bg-purple-50 p-3 text-purple-900">{c.preview}</p>}
      {preview && <details className="fb-sim">
        <summary>{locale === "es" ? "Probar calendario de citas" : locale === "pt" ? "Testar calendário de consultas" : "Try appointment calendar"}</summary>
        <div ref={calendar} className="fb-schedule" />
      </details>}
      <form method="post" onSubmit={submit} onInput={() => setResult(null)} aria-busy={loading}>
        <fieldset disabled={loading} className="mt-6 grid min-w-0 gap-5 sm:grid-cols-2">
          {fields.map(([name, type, limit, auto]) => (
            <label key={name} className={name === "subject" || name === "phone" ? "min-w-0 text-sm font-medium sm:col-span-2" : "min-w-0 text-sm font-medium"}>
              {t(name)} {name === "phone" && "(" + c.optional + ")"}
              <input name={name} type={type} required={name !== "phone"} autoComplete={auto}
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
          <button type="submit" className="w-fit rounded-full bg-[#753ca6] px-6 py-3 font-medium text-white hover:bg-[#57287f] disabled:opacity-60 sm:col-span-2">
            {loading ? t("sending") : preview ? c.run : t("submit")}
          </button>
        </fieldset>
        <div role="status" aria-live="polite">
          {result && <p className={failed ? "mt-4 rounded-xl bg-red-50 p-4 text-red-800" : "mt-4 rounded-xl bg-green-50 p-4 text-green-900"}>
            {result === "error" ? t("error") : c[result]}
          </p>}
        </div>
      </form>
    </Card>
  );
}
