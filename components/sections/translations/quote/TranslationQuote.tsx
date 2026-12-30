"use client";

import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, FileText, Languages, LockKeyhole, UploadCloud, X, Plus, Calculator, Clock3 } from "lucide-react";
import { Link } from "@/i18n/navigation";
import Container from "@/components/ui/Container";
import { estimate, deadline, currencies, type Currency, services, maxFiles, type Service, type Language } from "@/lib/translations/demo-pricing";
import { demoEnabled, useDemoPricing } from "@/lib/translations/demo-pricing-store";
import { inspectDocument, type LocalDocument, type DocumentError } from "@/lib/translations/local-document";
import styles from "./quote.module.css";

const demoDocs: LocalDocument[] = [
  { id: "demo-1", name: "Sample-certificate.pdf", size: 54000, pages: 2, kind: "pdf" },
  { id: "demo-2", name: "Sample-diploma.pdf", size: 67000, pages: 1, kind: "pdf" },
];

export default function TranslationQuote() {
  const t = useTranslations("translationQuote");
  const locale = useLocale();
  const [currency,setCurrency] = useState<Currency>("EUR");
  const pricing = useDemoPricing(currency);
  const [mode,setMode] = useState("translate");
  const [selected,setSelected] = useState<string[]>([]);
  const [apostilleEligibility,setApostilleEligibility] = useState<""|"digital"|"physical"|"unknown">("");
  const [category,setCategory] = useState("text");
  const translating = mode !== "apostille";
  const [step, setStep] = useState(0);
  const [documents, setDocuments] = useState<LocalDocument[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");
  const [service, setService] = useState<Service>("standard");
  const [urgent, setUrgent] = useState(false);
  const [comments, setComments] = useState("");
  const [email, setEmail] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [finished, setFinished] = useState(false);
  const [reference, setReference] = useState("");
  const [submittedTotal, setSubmittedTotal] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const runningRef = useRef(false);
  const pages = documents.reduce((sum, d) => sum + d.pages, 0);
  const bytes = documents.reduce((n,d)=>n+d.size,0);
  const marked = documents.filter(d=>mode==="apostille" || (mode==="both" && selected.includes(d.id)));
  const quote = estimate(pages,documents.length,translating ? service : null,urgent,pricing,marked.length);
  const eta = translating && !urgent ? deadline(category,pages,documents.length) : "pending";
  const money = (cents: number) => new Intl.NumberFormat(locale, { style: "currency", currency }).format(cents / 100);
  const apostilleReady = mode === "translate" || (marked.length > 0 && apostilleEligibility === "digital");
  const pairReady = apostilleReady && (!translating || ( !!source && !!target && source !== target && pricing.enabledLanguages.includes(source as Language) && pricing.enabledLanguages.includes(target as Language) && (mode!=="both" || marked.length>0)));
  const ready = step === 0 ? documents.length > 0 && !busy : step === 1 ? pairReady : step === 2 ? pairReady && pages > 0 : pairReady && confirmed && !!email.trim();
  const steps = ["documents", "translation", "quote", "request"] as const;

  async function addFiles(files: File[]) {
    if (runningRef.current || files.length === 0) return;
    runningRef.current = true;
    setBusy(true);
    setErrors([]);
    const available = maxFiles - documents.length;
    const next: LocalDocument[] = [];
    const failed: string[] = [];
    
    try {
      if (files.length > available || bytes + files.reduce((n,f)=>n+f.size,0) > 50*1024*1024) {
        setErrors([t("formats")]); return;
      }
      for (const file of files) {
        try {
          next.push(await inspectDocument(file));
        } catch (error) {
          const key = error instanceof Error && ["size", "format", "unreadable", "pages"].includes(error.message) ? error.message as DocumentError : "unreadable";
          failed.push(`${file.name}: ${t(`errors.${key}`)}`);
        }
      }
      setDocuments(current => [...current, ...next]);
      setApostilleEligibility("");
      setErrors(failed);
    } finally {
      runningRef.current = false;
      setBusy(false);
    }
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    void addFiles(files);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDrag(false);
    void addFiles(Array.from(event.dataTransfer.files));
  }

  const [comparison,setComparison] = useState<number | null>(null);
  const [failedCheck,setFailedCheck] = useState(false);
  async function checkRates() {
    setBusy(true);
    setFailedCheck(false);
    setComparison(null);
    try {
      const response = await fetch("/api/translation-estimate", {
        method:"POST", headers:{"Content-Type":"application/json"},
        referrerPolicy:"no-referrer", signal:AbortSignal.timeout(10000),
        body: JSON.stringify({mode,currency,service:translating ? service : null,
          pages:documents.map(d=>d.pages),urgent:translating && urgent,apostilles:marked.length,apostilleEligibility:marked.length ? apostilleEligibility : null}),
      });
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (result.currency!==currency || result.estimateOnly!==true || !Number.isSafeInteger(result.total)) throw new Error();
      setComparison(result.total);
    } catch { setFailedCheck(true); }
    finally { setBusy(false); }
  }

  function go(next: number) {
    setComparison(null);
    setFailedCheck(false);
    setStep(next);
    requestAnimationFrame(() => { headingRef.current?.focus({ preventScroll: true }); headingRef.current?.scrollIntoView({ block: "nearest", behavior: "instant" }); });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || !pairReady || pages < 1 || step !== 3) return;
    setSubmittedTotal(quote.total); setDocuments([]); setSelected([]);
    setReference("DEMO-" + crypto.randomUUID().slice(0, 8).toUpperCase());
    setComments(""); setEmail(""); setConfirmed(false); setFinished(true);
  }

  function reset() {
    setMode("translate"); setCategory("text"); setSelected([]); setApostilleEligibility(""); setDocuments([]); setErrors([]); setSource(""); setTarget(""); setService("standard"); setUrgent(false);
    setComments(""); setEmail(""); setConfirmed(false); setFinished(false); setReference(""); go(0);
  }

  return (
    <section className={styles.root}>
      <Container>
        <Link className={styles.backLink} href="/services/translations"><ArrowLeft size={17} />{t("backToService")}</Link>
        <div className={styles.hero}>
          <div>
            <div className={styles.kicker}><Languages size={18}/>{t("eyebrow")}</div>
            <h1>{t("title")}</h1>
            <p>{t("subtitle")}</p>
          </div>
          <div className={styles.heroIcon} aria-hidden="true"><Languages size={40} strokeWidth={1.5}/></div>
        </div>
        <div className={styles.demoNotice}><LockKeyhole size={19}/><span><strong>{t("demoLabel")}</strong> {t("demoText")}</span></div>
        {demoEnabled && <Link className={styles.sample} href="/services/translations/quote/admin">{t("admin.open")}</Link>}

        {finished ? (
          <div className={styles.successCard} role="status">
            <CheckCircle2 size={54} strokeWidth={1.5}/><h2>{t("successTitle")}</h2><p>{t("successText")}</p>
            <div className={styles.reference}>{reference}</div>
            <div className={styles.doneTotal}><span>{urgent && !pricing.urgencyPercent ? t("requestUrgent") : t("estimatedTotal")}</span><strong>{money(submittedTotal)}</strong></div>
            <button type="button" className={styles.primary} onClick={reset}>{t("newQuote")}</button>
          </div>
        ) : (
          <>
            <ol className={styles.steps} aria-label={t("progress")}>
              {steps.map((key, index) => (
                <li key={key} className={index === step ? styles.activeStep : index < step ? styles.completeStep : ""}>
                  <button type="button" disabled={index >= step || busy} onClick={() => go(index)} aria-current={index === step ? "step" : undefined}>
                    <span className={styles.stepNumber}>{index < step ? <Check size={18}/> : index + 1}</span><span>{t(`steps.${key}`)}</span>
                  </button>
                </li>
              ))}
            </ol>
            <div className={styles.layout}>
              <form className={styles.panel} onSubmit={submit}>
                <h2 tabIndex={-1} ref={headingRef}>{t(`headings.${steps[step]}`)}</h2>
                <p className={styles.description}>{t(`descriptions.${steps[step]}`)}</p>
                {step === 0 && <>
                  <div className={styles.fields}>
                    <label className={styles.field}>{t("serviceType")}<select value={mode} onChange={e=>{setMode(e.target.value);setUrgent(false);setApostilleEligibility("")}}>{["translate","apostille","both"].map(m=><option key={m} value={m}>{t(m)}</option>)}</select></label>
                    <label className={styles.field}>{t("currency")}<select value={currency} onChange={e=>{setCurrency(e.target.value as Currency);setSource("");setTarget("")}}>{currencies.map(c=><option key={c}>{c}</option>)}</select></label>
                  </div>
                  <div className={`${styles.dropzone} ${drag ? styles.dragging : ""}`} onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop}>
                    <UploadCloud size={38} strokeWidth={1.5}/>
                    <strong>{t("drop")}</strong>
                    <span>{t("formats")}</span>
                    <input type="file" ref={inputRef} multiple accept=".pdf,.jpg,.jpeg,.png" className={styles.hiddenInput} onChange={onFileChange} aria-label={t("browse")} disabled={busy}/>
                    <button className={styles.primary} type="button" onClick={() => inputRef.current?.click()} disabled={busy || documents.length >= maxFiles}>{busy ? t("reading") : t("browse")}</button>
                  </div>
                  <button type="button" className={styles.sample} disabled={busy || bytes+121000>50*1024*1024 || documents.length > maxFiles - 2 || documents.some(d => d.id.startsWith("demo-"))} onClick={() => {setDocuments(current => [...current, ...demoDocs]);setApostilleEligibility("");}}><Plus size={16}/>{t("useSamples")}</button>
                  {errors.length > 0 && <ul className={styles.errors} role="alert">{errors.map((error, index) => <li key={index}>{error}</li>)}</ul>}
                  {documents.length > 0 && <ul className={styles.files}>{documents.map(doc => <li key={doc.id} className={styles.file}>
                    <div className={styles.fileIcon}><FileText size={22}/></div>
                    <div className={styles.fileInfo}><strong>{doc.name}</strong><span>{t("pageCount", { count: doc.pages })} · {(doc.size / 1024).toFixed(0)} KB</span></div>
                    <button type="button" className={styles.remove} disabled={busy} onClick={() => {setDocuments(current => current.filter(d => d.id !== doc.id));setApostilleEligibility("");}} aria-label={t("remove", { name: doc.name })}><X size={20}/></button>
                  </li>)}</ul>}
                </>}
                {step === 1 && <>
                  {mode!=="translate" && <fieldset className={styles.services}>
                    <legend>{t("apostille")} · {money(pricing.apostille)} {t("perDocument")}</legend>
                    {documents.map(d=><label key={d.id} className={styles.languageOption}><input type="checkbox" disabled={!translating} checked={marked.includes(d)} onChange={e=>{setSelected(e.target.checked?[...selected,d.id]:selected.filter(id=>id!==d.id));setApostilleEligibility("");}}/><span style={{overflowWrap:"anywhere"}}>{d.name}</span></label>)}
                    <p className={styles.description}>{t("original")}</p>
                    <label className={styles.field}>{t("apostilleEligibility")}<select value={apostilleEligibility} onChange={e=>setApostilleEligibility(e.target.value as typeof apostilleEligibility)}><option value="">{t("eligibilityChoose")}</option><option value="digital">{t("eligibilityDigital")}</option><option value="physical">{t("eligibilityPhysical")}</option><option value="unknown">{t("eligibilityUnknown")}</option></select></label>
                    {(apostilleEligibility === "physical" || apostilleEligibility === "unknown") && <p className={styles.reviewNote} role="status">{t(apostilleEligibility === "physical" ? "physicalExcluded" : "eligibilityCheck")}</p>}
                  </fieldset>}
                  {translating && <>
                  <label className={styles.field}>{t("category")}<select value={category} onChange={e=>setCategory(e.target.value)}>{["text","civil","mixed"].map(k=><option key={k} value={k}>{t(k)}</option>)}</select></label>
                  <div className={styles.fields}>
                    <label className={styles.field}>{t("source")}<select value={source} onChange={e => setSource(e.target.value)}><option value="">{t("chooseLanguage")}</option>{pricing.enabledLanguages.map(lang => <option key={lang} value={lang}>{t(`languages.${lang}`)}</option>)}</select></label>
                    <label className={styles.field}>{t("target")}<select value={target} onChange={e => setTarget(e.target.value)}><option value="">{t("chooseLanguage")}</option>{pricing.enabledLanguages.map(lang => <option key={lang} value={lang} disabled={lang === source}>{t(`languages.${lang}`)}</option>)}</select></label>
                  </div>
                  {source && target && (source===target || !pricing.enabledLanguages.includes(source as Language) || !pricing.enabledLanguages.includes(target as Language)) && <p className={styles.errors} role="alert">{t(source === target ? "errors.sameLanguage" : "errors.unavailableLanguage")}</p>}
                  <fieldset className={styles.services}>
                    <legend>{t("serviceType")}</legend>
                    {services.map(key => <label key={key} className={`${styles.service} ${service === key ? styles.selectedService : ""}`}><input type="radio" name="service" checked={key === service} onChange={() => setService(key)}/><div><strong>{t(`services.${key}.title`)}</strong><span>{t(`services.${key}.description`)}</span></div><b>{money(pricing.rates[key].cents)}<small>{t(pricing.rates[key].unit === "page" ? "perPage" : "perDocument")}</small></b></label>)}
                  </fieldset>
                  <label className={styles.urgent}><input type="checkbox" checked={urgent} onChange={e => setUrgent(e.target.checked)}/><Clock3 size={20}/><span><strong>{t("urgent")}</strong><small>{pricing.urgencyPercent ? t("urgentDescription", { percent: pricing.urgencyPercent }) : t("requestUrgent")}</small></span></label>
                  </>}
                </>}
                {step === 2 && <>
                  <div className={styles.review}>
                    <div><span>{t("documents")}</span><strong>{documents.length} · {t("pageCount", { count: pages })}</strong></div>
                    <div><span>{t("serviceType")}</span><strong>{t(mode)}</strong></div>
                    {marked.length>0 && <div><span>{t("apostille")}</span><strong>{marked.map(d=>d.name).join(", ")}</strong></div>}
                    {translating && <><div><span>{t("source")}</span><strong>{source && t(`languages.${source}`)}</strong></div>
                    <div><span>{t("target")}</span><strong>{target && t(`languages.${target}`)}</strong></div>
                    <div><span>{t("serviceType")}</span><strong>{t(`services.${service}.title`)}</strong></div></>}
                  </div>
                  <div className={styles.reviewNote}><Calculator size={23}/><p>{t("reviewNote")}</p></div>
                </>}
                {step === 2 && demoEnabled && <>
                  <button type="button" className={styles.sample} disabled={busy} onClick={checkRates}>{busy ? t("reading") : t("checkRates")}</button>
                  <p className={styles.description}>{t("checkNotice")}</p>
                  {failedCheck && <p role="alert">{t("checkFailed")}</p>}
                  {comparison!==null && <p role="status" className={styles.reviewNote}>{t(comparison===quote.total ? "matchRate" : "differentRate")} {money(comparison)} {urgent && t("urgentDelivery")}</p>}
                </>}
                {step === 3 && <>
                  <button type="button" className={styles.sample} onClick={() => { setEmail("demo@example.com"); }}>{t("fillSample")}</button>
                  <div className={styles.fields}>
                    <label className={styles.field}>{t("comments")}<textarea rows={3} maxLength={1000} value={comments} onChange={e=>setComments(e.target.value)} autoComplete="off"/></label>
                    <label className={styles.field}>{t("email")}<input type="email" maxLength={150} value={email} onChange={e => setEmail(e.target.value)} placeholder="demo@example.com" required autoComplete="off"/></label>
                  </div>
                  <label className={styles.confirm}><input type="checkbox" required checked={confirmed} onChange={e => setConfirmed(e.target.checked)}/>{t("confirmDemo")}</label>
                </>}
                <div className={styles.actions}>
                  {step > 0 ? <button type="button" className={styles.secondary} disabled={busy} onClick={() => go(step - 1)}><ArrowLeft size={17}/>{t("previous")}</button> : <span/>}
                  {step < 3 ? <button type="button" className={styles.primary} disabled={!ready || busy} onClick={() => go(step + 1)}>{t("continue")}<ArrowRight size={18}/></button> : <button type="submit" className={styles.primary} disabled={!ready}>{t("simulate")}<ArrowRight size={18}/></button>}
                </div>
              </form>
              <aside className={styles.summary} aria-live="polite">
                <h2><Calculator size={22}/>{t("summary")}</h2>
                <dl>
                  <div><dt>{t("documents")}</dt><dd>{documents.length}</dd></div>
                  <div><dt>{t("pages")}</dt><dd>{pages}</dd></div>
                  {translating && pairReady && <div><dt>{t("translation")}</dt><dd>{t(`languages.${source}`)} → {t(`languages.${target}`)}</dd></div>}
                  {translating && <div><dt>{t("basePrice")}</dt><dd>{pairReady ? money(quote.base) : "—"}</dd></div>}
                  {marked.length>0 && <div><dt>{t("apostille")} × {marked.length}</dt><dd>{money(quote.apostilles)}</dd></div>}
                  {pairReady && pages>0 && translating && <div><dt>{t("translationDelivery")}</dt><dd>{t(eta)}</dd></div>}
                  {marked.length>0 && pages>0 && <div><dt>{t("apostilleDelivery")}</dt><dd>{t("sevenApostille")}</dd></div>}
                  {pairReady && quote.minimumAdjustment > 0 && <div><dt>{t("minimumAdjustment")}</dt><dd>{money(quote.minimumAdjustment)}</dd></div>}
                  {urgent && pairReady && <div><dt>{t("urgent")}</dt><dd>{pricing.urgencyPercent ? money(quote.surcharge) : t("pending")}</dd></div>}
                </dl>
                <div className={styles.total}><span>{t("estimatedTotal")}</span><strong>{pairReady && pages > 0 ? money(quote.total) : "—"}</strong><small>{t("demoRate")}</small>{urgent && <small>{!pricing.urgencyPercent ? t("requestUrgent") : t("urgentDelivery")}</small>}</div>
                <div className={styles.privacy}><LockKeyhole size={18}/><span>{t("localOnly")}</span></div>
              </aside>
            </div>
          </>
        )}
      </Container>
    </section>
  );
}
