"use client";
import { useRef, useState } from "react";
import { adminPath, type AdminLocale } from "@/lib/admin/access-policy";
import { applyAction, availableActions, changeDocument, hasReviewIssue, unsupportedApostille, urgentDeliveryPending, initialOrders, orderAmount, orderMode, requestProgress, payments, reviews, stages, type Action, type DemoOrder, type Payment, type Review, type Stage } from "@/lib/admin/demo-workflow";
import { copy } from "./copy";
import Container from "@/components/ui/Container";
import styles from "./workbench.module.css";

function Status({value, label}: {value: string; label: string}) {
  return <span className={styles.status} data-status={value}>{label}</span>;
}
function CompactProgress({order}: {order: DemoOrder}) {
  const progress = requestProgress(order);
  return <span className={styles.compactProgress} aria-hidden="true">
    <span className={styles.compactTrack}>{progress.steps.map(step=><span key={step.key} data-phase={step.phase}/>)}</span>
    <span className={styles.compactCount}>{progress.index+1}/{progress.total}</span>
  </span>;
}
function RequestProgress({order, locale}: {order: DemoOrder; locale: AdminLocale}) {
  const t = copy[locale].progress;
  const progress = requestProgress(order);
  const currentLabel = t.labels[progress.current];
  const summary = order.stage === "cancelled" ? t.stoppedAt + " " + currentLabel
    : order.stage === "customer" ? t.pausedAt + " " + currentLabel
    : copy[locale].stages[order.stage];
  return <section className={styles.progressSection} aria-label={t.title}>
    <div className={styles.progressHeading}><h3>{t.title}</h3><span>{t.step} {progress.index+1} {t.of} {progress.total}</span></div>
    <ol className={styles.progressTrack} aria-label={summary}>
      {progress.steps.map((step,i)=><li className={styles.progressStep} key={step.key} data-phase={step.phase} aria-current={step.key===progress.current ? "step" : undefined}>
        <span className={styles.progressMarker} aria-hidden="true">
          {step.phase==="completed" ? <svg viewBox="0 0 16 16" width="14" height="14" fill="none"><path d="m3.3 8.3 3.1 3.1 6.3-6.3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg> : step.phase==="paused" ? <svg viewBox="0 0 16 16" width="14" height="14" fill="none"><path d="M6 4v8M10 4v8" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/></svg> : step.phase==="stopped" ? <svg viewBox="0 0 16 16" width="14" height="14" fill="none"><path d="m4.5 4.5 7 7m0-7-7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg> : i+1}
        </span>
        <span className={styles.progressLabel}>{t.labels[step.key]}</span>
        <span className={styles.progressMobileLabel} aria-hidden="true">{t.mobileLabels[step.key]}</span>
      </li>)}
    </ol>
    <div className={styles.progressCurrent} data-phase={progress.steps[progress.index].phase} aria-live="polite">
      <span className={styles.currentDot} aria-hidden="true"></span>{summary}
    </div>
  </section>;
}
const primaryActions: ReadonlySet<Action> = new Set(["start_review", "ask_customer", "review_again", "confirm_quote", "start_work", "mark_ready", "deliver"]);

export default function RequestWorkbench({ locale }: {locale: AdminLocale}) {
  const t = copy[locale];
  const detailRef = useRef<HTMLElement>(null);
  const [orders, setOrders] = useState(initialOrders);
  const [selectedId, setSelectedId] = useState("FB-DEMO-001");
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState<Stage | "all">("all");
  const [payment, setPayment] = useState<Payment | "all">("all");
  const path = adminPath(locale);
  const visible = orders.filter(o => (stage === "all" || o.stage === stage) && (payment === "all" || o.payment === payment) && o.id.toLowerCase().includes(query.trim().toLowerCase()));
  const selected = visible.find(o => o.id === selectedId) ?? visible[0];
  const stats = [
    {label:t.total, count:orders.length},
    {label:t.reviewCount,count:orders.filter(o=>o.stage==="received" || o.stage==="review").length},
    {label:t.pendingCount,count:orders.filter(o=>o.stage==="customer").length},
    {label:t.workingCount,count:orders.filter(o=>o.stage==="working" || o.stage==="ready").length},
  ];
  function update(id: string, fn: (order:DemoOrder)=>DemoOrder) { setOrders(current => current.map(o => o.id === id ? fn(o) : o)); }
  function selectOrder(id: string) {
    setSelectedId(id);
    if (window.matchMedia("(max-width: 850px)").matches) {
      requestAnimationFrame(() => detailRef.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" }));
    }
  }
  function reset() { setOrders(initialOrders()); setQuery(""); setStage("all"); setPayment("all"); setSelectedId("FB-DEMO-001"); }
  return <section className={styles.root}><Container>
    <nav className={styles.nav} aria-label={t.title}>
      <a href={path}>← {t.back}</a>
      <a href={path.replace(/\/admin$/, "") + "/services/translations/quote/admin"}>{t.pricing} →</a>
    </nav>
    <header className={styles.hero}><div><h1>{t.title}</h1><p>{t.subtitle}</p></div><button className={styles.reset} onClick={reset}>{t.reset}</button></header>
    <p className={styles.notice} role="note">{t.demo}</p>
    <div className={styles.stats}>{stats.map(s=><div key={s.label} className={styles.stat}><span>{s.label}</span><strong>{s.count}</strong></div>)}</div>
    <div className={styles.workspace}>
      <aside className={styles.listPanel}>
        <h2>{t.inbox} <span className={styles.smallCount}>{visible.length}</span></h2>
        <div className={styles.filters}>
          <label>{t.search}<input type="search" value={query} onChange={e=>setQuery(e.target.value.slice(0,40))} placeholder="FB-DEMO" /></label>
          <div className={styles.filterGrid}>
            <label>{t.stageFilter}<select value={stage} onChange={e=>setStage(e.target.value as Stage|"all")}><option value="all">{t.all}</option>{stages.map(s=><option key={s} value={s}>{t.stages[s]}</option>)}</select></label>
            <label>{t.paymentFilter}<select value={payment} onChange={e=>setPayment(e.target.value as Payment|"all")}><option value="all">{t.all}</option>{payments.map(p=><option key={p} value={p}>{t.payments[p]}</option>)}</select></label>
          </div>
        </div>
        <div className={styles.orders}>
          {visible.map(order=><button key={order.id} type="button" className={styles.order} aria-pressed={selected?.id===order.id} onClick={()=>selectOrder(order.id)}>
            <span className={styles.orderTop}><strong>{order.id}</strong><span>{new Intl.NumberFormat(locale,{style:"currency",currency:order.currency}).format(orderAmount(order)/100)}</span></span>
            <span className={styles.orderDesc}>{t.modes[orderMode(order)]}{order.service ? " · "+t.services[order.service] : ""}{order.urgent ? " · "+t.urgent : ""}</span>
            <span className={styles.badges}><Status value={order.stage} label={t.stages[order.stage]} /><Status value={order.payment} label={t.payments[order.payment]}/></span>
            <CompactProgress order={order}/>
          </button>)}
          {!visible.length && <p className={styles.empty}>{t.noResults}</p>}
        </div>
      </aside>
      {selected ? <article className={styles.detail} ref={detailRef} key={selected.id}>
        <div className={styles.detailHeader}>
          <div><p>{t.request}</p><h2>{selected.id}</h2><div className={styles.badges}><Status value={selected.stage} label={t.stages[selected.stage]}/><Status value={selected.payment} label={t.payments[selected.payment]}/>{selected.urgent&&<Status value="urgent" label={t.urgent}/>}</div></div>
          <div className={styles.amount}><span>{t.budget}</span><strong>{new Intl.NumberFormat(locale,{style:"currency",currency:selected.currency}).format(orderAmount(selected)/100)}</strong></div>
        </div>
        <RequestProgress order={selected} locale={locale}/>
        {(selected.urgent || hasReviewIssue(selected) || selected.payment === "refund_pending" || selected.payment === "refunded") && <div className={styles.warning}>
          {selected.urgent && <p>{urgentDeliveryPending(selected) ? t.urgentDetail : t.urgentAgreed}</p>}{unsupportedApostille(selected) && <p>{t.physicalExcluded}</p>}{hasReviewIssue(selected) && <p>{t.issueHint}</p>}{(selected.payment==="refund_pending" || selected.payment==="refunded") && <p>{t.refundHint}</p>}
        </div>}
        <section className={styles.detailSection}>
          <h3>{t.details}</h3>
          <dl className={styles.facts}>
            <div><dt>{t.received}</dt><dd>{new Intl.DateTimeFormat(locale,{dateStyle:"medium",timeZone:"UTC"}).format(new Date(selected.received+"T12:00:00Z"))}</dd></div>
            <div><dt>{t.mode}</dt><dd>{t.modes[orderMode(selected)]}{selected.service ? " · "+t.services[selected.service] : ""}</dd></div>
            {selected.source && selected.target && <div><dt>{t.language}</dt><dd>{t.languages[selected.source]} → {t.languages[selected.target]}</dd></div>}
            <div><dt>{t.method}</dt><dd>{t.methods[selected.method]}</dd></div><div><dt>{t.provider}</dt><dd>{selected.provider}</dd></div>
          </dl>
          <p className={styles.helper}>{t.deliveryHint}</p>
        </section>
        <section className={styles.detailSection}>
          <h3>{t.documents}</h3><p className={styles.helper}>{t.reviewHint}</p>
          <div className={styles.documents}>{selected.documents.map((d,i)=><div className={styles.document} key={i}>
            <div className={styles.fileMark} aria-hidden="true"><svg width="20" height="24" viewBox="0 0 20 24" fill="none"><path d="M3 1h9l5 5v17H3zM12 1v6h5M6 12h8M6 16h8" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/></svg></div>
            <div className={styles.docName}><strong>{t.documentKinds[d.kind]}</strong><span>{d.pages} {t.pages}{d.apostille ? " · "+t.apostille : ""}</span></div>
            {selected.stage === "review" && d.review !== "physical_unsupported" ? <select aria-label={t.documentKinds[d.kind]} value={d.review} onChange={e=>update(selected.id,o=>changeDocument(o,i,e.target.value as Review))}>{reviews.filter(r=>r!=="physical_unsupported"||d.apostille).map(r=><option key={r} value={r}>{t.reviews[r]}</option>)}</select> : <Status value={d.review} label={t.reviews[d.review]}/>}
          </div>)}</div>
          <p className={styles.helper}>{t.retention}</p>
        </section>
        <section className={styles.detailSection}>
          <h3>{t.payment}</h3>
          <div className={styles.paymentLine}><span>{t.methods[selected.method]} · {selected.provider}</span><Status value={selected.payment} label={t.payments[selected.payment]}/></div>
          <p className={styles.helper}>{t.confirmedHint}</p>
        </section>
        <div className={styles.actionPanel} aria-live="polite">
          {availableActions(selected).length > 0 ? availableActions(selected).map(a=><button type="button" key={a} className={primaryActions.has(a)?styles.primary:styles.secondary} onClick={()=>update(selected.id,o=>applyAction(o,a))}>{t.actions[a]}</button>) : <p>{t.noActions}</p>}
        </div>
        <section className={styles.detailSection}>
          <h3>{t.timeline}</h3>
          <ol className={styles.timeline}>{[...selected.events].reverse().map((event,i)=><li key={i}><span aria-hidden="true"></span>{t.events[event]}</li>)}</ol>
        </section>
      </article> : <article className={styles.detail}><p className={styles.empty}>{t.selectOrder}</p></article>}
    </div>
  </Container></section>;
}
