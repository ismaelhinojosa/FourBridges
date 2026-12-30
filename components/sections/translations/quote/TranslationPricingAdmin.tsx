"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import { useTranslations, useLocale } from "next-intl";
import { ArrowLeft, ArrowRight, Calculator, Settings2, LockKeyhole, Save } from "lucide-react";
import { Link } from "@/i18n/navigation";
import Container from "@/components/ui/Container";
import { availableLanguages, estimate, defaults, currencies, type Currency, parseDemoPricing, services, type BillingUnit, type DemoPricing, type Language, type Service } from "@/lib/translations/demo-pricing";
import { saveDemoPricing, useDemoPricing } from "@/lib/translations/demo-pricing-store";
import styles from "./quote.module.css";

type Draft = {
  rates: Record<Service, { amount: string; unit: BillingUnit }>;
  apostille: string;
  minimum: string;
  urgency: string;
  languages: Language[];
};
function toDraft(pricing: DemoPricing): Draft {
  return {
    rates: Object.fromEntries(services.map(service => [service, { amount: String(pricing.rates[service].cents / 100), unit: pricing.rates[service].unit }])) as Draft["rates"],
    apostille: String(pricing.apostille / 100),
    minimum: String(pricing.minimumCents / 100),
    urgency: String(pricing.urgencyPercent),
    languages: [...pricing.enabledLanguages],
  };
}
function fromDraft(draft: Draft): DemoPricing | null {
  const money = (s: string) => /^\d+(?:\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : NaN;
  return parseDemoPricing({
    rates: Object.fromEntries(services.map(service => [service, { cents: money(draft.rates[service].amount), unit: draft.rates[service].unit }])),
    apostille: money(draft.apostille),
    minimumCents: money(draft.minimum),
    urgencyPercent: /^\d+$/.test(draft.urgency) ? Number(draft.urgency) : NaN,
    enabledLanguages: draft.languages,
  });
}
const subscribeHydration = () => () => {};

export default function TranslationPricingAdmin() {
  const [currency, setCurrency] = useState<Currency>("EUR");
  const saved = useDemoPricing(currency);
  const hydrated = useSyncExternalStore(subscribeHydration, () => true, () => false);
  return <PricingEditor key={currency + JSON.stringify(saved)} currency={currency} switchTo={setCurrency} saved={saved} hydrated={hydrated} />;
}
function PricingEditor({ saved, hydrated, currency, switchTo }: { currency: Currency; switchTo: (value: Currency) => void; saved: DemoPricing; hydrated: boolean }) {
  const t = useTranslations("translationQuote");
  const a = useTranslations("translationQuote.admin");
  const locale = useLocale();
  const [draft, setDraft] = useState<Draft>(() => toDraft(saved));
  const [status, setStatus] = useState<"saved" | "error" | "reset" | "">("");
  const [testService, setTestService] = useState<Service>("standard");
  const [testUrgent, setTestUrgent] = useState(false);
  const [testPages, setTestPages] = useState(3);
  const [testDocuments, setTestDocuments] = useState(2);
  const valid = fromDraft(draft);
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(saved));
  const [count, setCount] = useState(0);
  const quote = valid && estimate(testPages, testDocuments, testService, testUrgent, valid, Math.min(count,testDocuments));
  const money = (cents: number) => new Intl.NumberFormat(locale, { style: "currency", currency }).format(cents / 100);
  function update(patch: Partial<Draft>) { setDraft(current => ({ ...current, ...patch })); setStatus(""); }
  function changeRate(service: Service, patch: Partial<Draft["rates"][Service]>) {
    setDraft(current => ({ ...current, rates: { ...current.rates, [service]: { ...current.rates[service], ...patch } } }));
    setStatus("");
  }
  function save(event: FormEvent) {
    event.preventDefault();
    if (!valid) return;
    if (saveDemoPricing(valid,currency)) setStatus("saved"); else setStatus("error");
  }

  return <section className={styles.root}><Container>
    <Link className={styles.backLink} href="/services/translations/quote"><ArrowLeft size={17}/>{a("back")}</Link>
    <div className={styles.hero}><div><div className={styles.kicker}><Settings2 size={18}/>{a("eyebrow")}</div><h1>{a("title")}</h1><p>{a("subtitle")}</p></div><div className={styles.heroIcon} aria-hidden="true"><Settings2 size={40} strokeWidth={1.5}/></div></div>
    <div className={styles.demoNotice}><LockKeyhole size={19}/><span><strong>{t("demoLabel")}</strong> {a("notice")} <Link href="/admin" style={{ textDecoration: "underline", fontWeight: 600 }}>{locale === "es" ? "Acceso privado con Google" : locale === "pt" ? "Acesso privado com Google" : "Private Google sign-in"} →</Link></span></div>
    <div className={styles.layout}>
      <form className={styles.panel} onSubmit={save} inert={!hydrated}>
        <label className={styles.field}>{t("currency")}<select value={currency} onChange={e=>{if(!dirty || window.confirm(t("discard"))) switchTo(e.target.value as Currency)}}>{currencies.map(c=><option key={c}>{c}</option>)}</select></label>
        <p className={styles.description}>{t("separate")}</p>
        <h2>{a("rates")}</h2><p className={styles.description}>{a("ratesDescription")}</p>
        <div className={styles.rateGrid}>
          {services.map(service => <div key={service} className={styles.rateRow}>
            <strong>{t(`services.${service}.title`)}</strong>
            <label className={styles.field}>{a("rate")} ({currency})<input type="number" step=".01" min=".01" max="10000" value={draft.rates[service].amount} onChange={e => changeRate(service, { amount: e.target.value })} required /></label>
            <label className={styles.field}>{a("unit")}<select value={draft.rates[service].unit} onChange={e => changeRate(service, { unit: e.target.value as BillingUnit })}><option value="page">{a("page")}</option><option value="document">{a("document")}</option></select></label>
          </div>)}
        </div>
        <label className={styles.field}>{t("apostille")} {t("perDocument")} ({currency})<input type="number" step=".01" min=".01" max="10000" required value={draft.apostille} onChange={e=>update({apostille:e.target.value})}/></label>
        <h2 className={styles.adminHeading}>{a("adjustments")}</h2>
        <div className={styles.fields}>
          <label className={styles.field}>{a("minimum")} ({currency})<input type="number" required min="0" max="10000" step=".01" value={draft.minimum} onChange={e => update({minimum:e.target.value})}/></label>
          <label className={styles.field}>{a("urgency")} (%)<input type="number" required min="0" max="100" step="1" value={draft.urgency} onChange={e => update({urgency:e.target.value})}/></label>
        </div>
        <p className={styles.description}>{a("adjustmentsDescription")}</p>
        <fieldset className={styles.services}>
          <legend className={styles.adminLegend}>{a("languages")}</legend>
          <p className={styles.description}>{a("languagesDescription")}</p>
          <div className={styles.languageGrid}>
            {availableLanguages.map(lang => <label className={styles.languageOption} key={lang}><input type="checkbox" checked={draft.languages.includes(lang)} onChange={e => update({languages:e.target.checked ? [...draft.languages,lang] : draft.languages.filter(item => item !== lang)})}/>{t(`languages.${lang}`)}</label>)}
          </div>
        </fieldset>
        {!valid && <p className={styles.errors} role="alert">{a("invalid")}</p>}
        {status === "error" && <p className={styles.errors} role="alert">{a("saveError")}</p>}
        <p className={styles.adminStatus} role="status">{status === "reset" ? a("resetPending") : dirty ? a("unsaved") : a("current")}</p>
        <div className={styles.actions}>
          <button type="button" className={styles.secondary} onClick={() => {setDraft(toDraft(defaults(currency)));setStatus("reset");}}>{a("reset")}</button>
          <button type="submit" className={styles.primary} disabled={!valid || !dirty}><Save size={17}/>{a("save")}</button>
        </div>
      </form>
      <aside className={styles.summary} inert={!hydrated}>
        <h2><Calculator size={22}/>{a("simulator")}</h2>
        <p className={styles.description}>{a("simulationDescription")}</p>
        <div className={styles.fields}>
          <label className={styles.field}>{t("pages")}<input type="number" min={testDocuments} max="2000" value={testPages} onChange={e => setTestPages(Math.min(2000,Math.max(testDocuments,Math.trunc(Number(e.target.value)||testDocuments))))}/></label>
          <label className={styles.field}>{t("documents")}<input type="number" min="1" max="10" value={testDocuments} onChange={e => {const n = Math.min(10,Math.max(1,Math.trunc(Number(e.target.value)||1)));setTestDocuments(n);setTestPages(p=>Math.max(p,n));}}/></label>
        </div>
        <label className={styles.field}>{t("serviceType")}<select value={testService} onChange={e => setTestService(e.target.value as Service)}>{services.map(service=><option key={service} value={service}>{t(`services.${service}.title`)}</option>)}</select></label>
        <label className={styles.urgent}><input type="checkbox" checked={testUrgent} onChange={e=>setTestUrgent(e.target.checked)}/>{t("urgent")}</label>
        <label className={styles.field}>{t("apostille")}<select value={Math.min(count,testDocuments)} onChange={e=>setCount(Number(e.target.value))}>{Array.from({length:testDocuments+1},(_,i)=><option key={i}>{i}</option>)}</select></label>
        <dl aria-live="polite">
          <div><dt>{t("apostille")}</dt><dd>{quote ? money(quote.apostilles) : "—"}</dd></div>
          <div><dt>{t("basePrice")}</dt><dd>{quote ? money(quote.base) : "—"}</dd></div>
          <div><dt>{t("minimumAdjustment")}</dt><dd>{quote ? money(quote.minimumAdjustment) : "—"}</dd></div>
          <div><dt>{t("urgent")}</dt><dd>{quote ? money(quote.surcharge) : "—"}</dd></div>
        </dl>
        <div className={styles.total}><span>{t("estimatedTotal")}</span><strong>{quote ? money(quote.total) : "—"}</strong><small>{t("demoRate")}</small></div>
        <Link className={styles.sample} href="/services/translations/quote">{a("testCustomer")}<ArrowRight size={17}/></Link>
      </aside>
    </div>
  </Container></section>;
}
