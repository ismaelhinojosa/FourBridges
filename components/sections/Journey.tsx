"use client";

import ContactForm from "./contact/ContactForm";
import DestinationGrid from "./DestinationGrid";
import { useRef, useState } from "react";
import { guide, services } from "./guide";
import "./guide.css";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { whatsappUrl } from "@/components/whatsapp";
import { FaWhatsapp } from "react-icons/fa";
import { ArrowRight, Copy, Mail, X } from "lucide-react";

type Destination = { code: string; name: string; href: string; visas: string[] };

// Coordinates of representative cities on the equirectangular map.
const points: Record<string, [number, number]> = {
  US: [212, 90], CA: [201, 85], BR: [267, 219], PT: [342, 95],
  ES: [353, 91], FR: [365, 74], IE: [347, 65], GB: [360, 69],
  IT: [385, 88], DE: [387, 67], AE: [471, 122], AU: [662, 240],
  AR: [243, 208], PE: [206, 170], CO: [212, 142], VE: [226, 133],
  MX: [162, 118], EC: [203, 150], CL: [219, 206], PY: [245, 192],
  UY: [248, 208],
};

const additionalOrigins = [
  { code: "AR", en: "Argentina", es: "Argentina", pt: "Argentina" },
  { code: "PE", en: "Peru", es: "Perú", pt: "Peru" },
  { code: "CO", en: "Colombia", es: "Colombia", pt: "Colômbia" },
  { code: "VE", en: "Venezuela", es: "Venezuela", pt: "Venezuela" },
  { code: "MX", en: "Mexico", es: "México", pt: "México" },
  { code: "EC", en: "Ecuador", es: "Ecuador", pt: "Equador" },
  { code: "CL", en: "Chile", es: "Chile", pt: "Chile" },
  { code: "PY", en: "Paraguay", es: "Paraguay", pt: "Paraguai" },
  { code: "UY", en: "Uruguay", es: "Uruguay", pt: "Uruguai" },
];

const labels = {
  es: {
    title: "Traza tu ruta", origin: "País de partida", destination: "Destino",
    goal: "Motivo de consulta", more: "Ver destino", prepare: "Preparar consulta",
    open: "Abrir WhatsApp", note: "Revisa el mensaje y elige cómo contactar al equipo.",
    mail: "Continuar por correo", close: "Cerrar",
    draft: "Mensaje editable", copy: "Copiar mensaje", copied: "Copiado",
    manual: "Selecciona el texto y cópialo.", other: "Otra consulta", otherCountry: "Otro",
    translation: "Traducción de documentos",
    intro: "Hola, quisiera consultar sobre", question: "¿Qué información necesitan y cuánto cuesta la consulta?",
  },
  pt: {
    title: "Trace sua rota", origin: "País de partida", destination: "Destino",
    goal: "Motivo da consulta", more: "Ver destino", prepare: "Preparar consulta",
    open: "Abrir WhatsApp", note: "Revise a mensagem e escolha como entrar em contato.",
    mail: "Continuar por e-mail", close: "Fechar",
    draft: "Mensagem editável", copy: "Copiar mensagem", copied: "Copiado",
    manual: "Selecione o texto e copie.", other: "Outra consulta", otherCountry: "Outro",
    translation: "Tradução de documentos",
    intro: "Olá, gostaria de saber mais sobre", question: "Quais informações são necessárias e quanto custa a consulta?",
  },
  en: {
    title: "Plan your journey", origin: "Starting country", destination: "Destination",
    goal: "Topic", more: "Explore destination", prepare: "Prepare enquiry",
    open: "Open WhatsApp", note: "Review your message and choose how to contact us.",
    mail: "Continue by email", close: "Close",
    draft: "Editable message", copy: "Copy message", copied: "Copied",
    manual: "Select and copy the text.", other: "Other enquiry", otherCountry: "Other",
    translation: "Document translation",
    intro: "Hello, I would like to ask about", question: "What information do you need and how much is a consultation?",
  },
};

export default function Journey({ countries }: { countries: Destination[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [emailOpen, setEmailOpen] = useState(false);
  const planner = useRef<HTMLDivElement>(null);
  const locale = useLocale();
  const t = labels[locale as keyof typeof labels] ?? labels.en;
  const g = guide[locale as keyof typeof guide] ?? guide.en;
  const labelsForCountry = useTranslations("countries");
  const [guided, setGuided] = useState(false);
  const [goal, setGoal] = useState(-1);
  const [from, setFrom] = useState("BR");
  const [to, setTo] = useState("ES");
  const [topic, setTopic] = useState("");
  const [draft, setDraft] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const target = countries.find(country => country.code === to) ?? {
    code: "OTHER",
    name: t.otherCountry,
    href: "",
    visas: [],
  };
  const matches = services(goal, target.visas, t.translation, key => labelsForCountry(key));
  const service = topic || (guided ? matches[0] : target.visas[0]);
  const origins = [
    ...countries,
    ...additionalOrigins.map(({ code, en, es, pt }) => ({
      code,
      name: locale === "pt" ? pt : locale === "es" ? es : en,
    })),
    { code: "BO", name: locale === "pt" ? "Bolívia" : "Bolivia" },
    { code: "OTHER", name: t.otherCountry },
  ].sort((a, b) => a.name.localeCompare(b.name, locale));
  const origin = origins.find(country => country.code === from)!;
  const subject = [origin.name, target.name].join(" → ") + " · " +
    (service || g.options[goal] || t.other);
  const originPoint: [number, number] | undefined = from === "BO" ? [228, 205] : points[from];
  const destinationPoint = points[to];
  const hasRoute = originPoint !== undefined && destinationPoint !== undefined;
  const [x, y] = originPoint ?? [0, 0];
  const [endX, endY] = destinationPoint ?? [0, 0];
  const distance = hasRoute ? Math.hypot(endX - x, endY - y) : 0;
  const duration = Math.min(9, 4 + distance / 65) + "s";
  const bend = Math.max(32, distance / 3);
  const vertical = Math.abs(x - endX) < Math.abs(y - endY);
  const controlX = (x + endX) / 2 + (vertical ? bend : 0);
  const peak = vertical ? (y + endY) / 2 : Math.max(4, Math.min(y, endY) - bend);
  const route = hasRoute ? `M${x} ${y} Q${controlX} ${peak} ${endX} ${endY}` : "";
  function reset() {
    setDraft(null);
    setStatus("");
  }
  function selectDestination(code: string) {
    if (code === from && code !== "OTHER") setFrom(to);
    setTo(code);
    setTopic("");
    reset();
  }
  function plan(code: string) {
    if (code !== to) selectDestination(code);
    planner.current?.focus({ preventScroll: true });
    planner.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      block: "start",
    });
  }
  return (
    <>
    <div ref={planner} tabIndex={-1} aria-label={t.title} role="region" className="fb-journey">
      <div>
        <h3>{t.title}</h3>
        <div className="fb-selects">
          <label>{t.origin}
            <select value={from} onChange={event => { setFrom(event.target.value); reset(); }}>
              {origins.filter(c => c.code !== to || c.code === "OTHER").map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
          </label>
          <label>{t.destination}
            <select value={to} onChange={event => selectDestination(event.target.value)}>
              {[...countries, { code: "OTHER", name: t.otherCountry }].map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
          </label>
        </div>
        {draft === null && <button className="fb-guide-toggle" type="button" aria-expanded={guided}
          onClick={() => { setGuided(!guided); setGoal(-1); setTopic(""); }}>
          {guided ? g.back : g.start}
        </button>}
        {guided ? <div className="fb-guide">
          <h4>{g.ask}</h4>
          <div className="fb-goals">
            {g.options.map((option, index) => (
              <button type="button" key={option} aria-pressed={goal === index}
                onClick={() => {
                  if (goal === index) return;
                  setGoal(index);
                  setTopic("");
                  reset();
                }}>{option}</button>
            ))}
          </div>
          <div aria-live="polite">
            {goal >= 0 && (matches.length ? <>
              <label>{g.related}
                <select value={service} onChange={event => { setTopic(event.target.value); reset(); }}>
                  {matches.map(item => <option key={item}>{item}</option>)}
                </select>
              </label>
              <p>{g.note}</p>
            </> : <p>{g.missing}</p>)}
          </div>
        </div> : <label>{t.goal}
          <select value={topic || target.visas[0] || t.translation} onChange={event => { setTopic(event.target.value); reset(); }}>
            {[...target.visas, t.translation, t.other].map(item => <option key={item}>{item}</option>)}
          </select>
        </label>}
        {draft === null && <button type="button" disabled={guided && goal < 0} className="fb-action" onClick={() => {
          const routeText = origin.name + " → " + target.name;
          const purpose = guided && !service ? g.summary + " " + g.options[goal].toLocaleLowerCase(locale) + ". " : "";
          const request = service ? t.intro + " " + service + ". " : "";
          setDraft(request + purpose + routeText + ". " + (guided ? g.help : t.question));
          setStatus("");
        }}>{t.prepare} <ArrowRight size={17} /></button>}
        {draft !== null && <div>
          <label>{t.draft}
            <textarea autoFocus maxLength={3000} rows={5} value={draft} onChange={event => { setDraft(event.target.value); setStatus(""); }} />
          </label>
          <small>{t.note}</small>
          <button type="button" className="fb-guide-toggle" onClick={reset}>{g.choose}</button>
          {draft.trim() && (
            <div className="flex flex-wrap gap-x-3">
              <a className="fb-action" target="_blank" rel="noopener noreferrer"
                href={`${whatsappUrl}?text=${encodeURIComponent(draft.trim())}`}>
                <FaWhatsapp size={19} /> {t.open}
              </a>
              <button type="button" className="fb-action" aria-haspopup="dialog"
                onClick={() => {
                  setEmailOpen(true);
                  dialog.current?.showModal();
                }}>
                <Mail size={18} aria-hidden="true" /> {t.mail}
              </button>
            </div>
          )}
          <button type="button" className="fb-copy" onClick={async () => {
            try {
              await navigator.clipboard.writeText(draft);
              setStatus(t.copied);
            } catch {
              setStatus(t.manual);
            }
          }}><Copy size={16} /> {t.copy}</button>
          <small role="status">{status}</small>
        </div>}
      </div>
      <div className="fb-map">
        <svg key={route} viewBox="0 0 720 300" aria-hidden="true">
          {hasRoute && <>
            <path d={route} fill="none" stroke="#74429f" strokeWidth="2" strokeDasharray="4 5" />
            <circle cx={x} cy={y} r="5" fill="#584175" />
            <circle cx={endX} cy={endY} r="11" fill="#ac63eb" opacity=".28" />
            <circle cx={endX} cy={endY} r="5" fill="#7723ba" />
            <g className="fb-traveller" opacity="0">
              <path
                d="M15 0 Q14 -2 10 -2 L4 -2 -4 -12 -7 -12 -3 -2 -10 -1.5 -13 -5 -15 -5 -13 0 -15 5 -13 5 -10 1.5 -3 2 -7 12 -4 12 4 2 10 2 Q14 2 15 0Z"
                fill="#7933aa" stroke="white" strokeWidth="3" strokeLinejoin="round" paintOrder="stroke"
                transform={distance < 45 ? "scale(.75)" : undefined}
              />
              <animateMotion
                path={route} rotate="auto" dur={duration} repeatCount="indefinite"
                calcMode="linear" keyPoints="0;1;1" keyTimes="0;.85;1"
              />
              <animate
                attributeName="opacity" values="0;1;1;0;0" keyTimes="0;.09;.75;.85;1"
                dur={duration} repeatCount="indefinite"
              />
            </g>
          </>}
        </svg>
        <p aria-live="polite">{origin.name} → {target.name}</p>
        {target.href && <Link href={target.href}>{t.more} <ArrowRight size={16} /></Link>}
      </div>
    </div>
    <dialog ref={dialog} aria-label={t.mail} onClose={() => setEmailOpen(false)}
      className="m-auto max-h-[90dvh] w-[min(94vw,700px)] overflow-y-auto overscroll-contain rounded-3xl bg-white text-slate-800 shadow-xl backdrop:bg-slate-950/50">
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-2">
        <span className="font-semibold">{t.mail}</span>
        <button type="button" onClick={() => dialog.current?.close()} aria-label={t.close}
          className="grid size-11 place-items-center rounded-full text-purple-900 hover:bg-purple-50">
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      {emailOpen && draft !== null && (
        <ContactForm initialSubject={subject} initialMessage={draft}
          onMessageEdit={message => { setDraft(message); setStatus(""); }} />
      )}
    </dialog>
    <DestinationGrid countries={countries} onPlan={plan} />
    </>
  );
}
