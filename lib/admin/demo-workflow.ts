// Fixed synthetic fixtures only. Not a real order, payment or authorization service.
import { defaults, estimate, type Currency, type Service } from "../translations/demo-pricing";

export const stages = ["received", "review", "customer", "confirmed", "working", "ready", "delivered", "cancelled"] as const;
export type Stage = typeof stages[number];
export const payments = ["pending", "verification", "paid", "refund_pending", "refunded"] as const;
export type Payment = typeof payments[number];
export const reviews = ["pending", "valid", "unreadable", "original_required"] as const;
export type Review = typeof reviews[number];
export const documentKinds = ["birth", "degree", "transcript", "marriage", "contract", "certificate"] as const;
type DocumentKind = typeof documentKinds[number];
export const actions = ["start_review", "ask_customer", "review_again", "confirm_quote", "record_payment", "verify_payment", "start_work", "mark_ready", "deliver", "request_refund", "finish_refund", "cancel"] as const;
export type Action = typeof actions[number];
export type Event = Action | "created" | "document_reviewed";
export type DemoDocument = { kind: DocumentKind; pages: number; review: Review; apostille: boolean; physicalOriginal: boolean };
export type DemoOrder = {
  id: string; received: string; service: Service | null; source: "pt" | "es" | "en" | null; target: "pt" | "es" | "en" | null;
  currency: Currency; method: "pix" | "zelle" | "transfer"; urgent: boolean; stage: Stage; payment: Payment;
  documents: DemoDocument[]; events: Event[];
};
const doc = (kind: DocumentKind, pages: number, review: Review = "pending", apostille = false, physicalOriginal = false): DemoDocument => ({ kind, pages, review, apostille, physicalOriginal });
const common = { service: "certified" as const, source: "pt" as const, target: "es" as const, currency: "EUR" as const, method: "transfer" as const, urgent: false, stage: "received" as const, payment: "pending" as const, events: ["created"] as Event[] };
export function initialOrders(): DemoOrder[] {
  return [
    { ...common, id: "FB-DEMO-001", received: "2026-12-29", documents: [doc("birth", 1), doc("degree", 2)] },
    { ...common, id: "FB-DEMO-002", received: "2026-12-28", service: null, source: null, target: null, currency: "BRL", method: "pix", stage: "review", payment: "verification", documents: [doc("birth", 1, "valid", true), doc("marriage", 1, "original_required", true, true)], events: ["created", "start_review", "record_payment", "document_reviewed"] },
    { ...common, id: "FB-DEMO-003", received: "2026-12-28", service: "sworn", currency: "USD", method: "zelle", stage: "customer", payment: "paid", documents: [doc("degree", 2, "unreadable")], events: ["created", "start_review", "record_payment", "verify_payment", "document_reviewed", "ask_customer"] },
    { ...common, id: "FB-DEMO-004", received: "2026-12-27", stage: "confirmed", payment: "paid", documents: [doc("birth", 1, "valid", true), doc("transcript", 3, "valid")], events: ["created", "start_review", "document_reviewed", "document_reviewed", "confirm_quote", "record_payment", "verify_payment"] },
    { ...common, id: "FB-DEMO-005", received: "2026-12-26", service: "standard", source: "en", target: "pt", currency: "USD", method: "zelle", stage: "working", payment: "paid", documents: [doc("contract", 12, "valid")], events: ["created", "start_review", "document_reviewed", "confirm_quote", "record_payment", "verify_payment", "start_work"] },
    { ...common, id: "FB-DEMO-006", received: "2026-12-24", currency: "BRL", source: "es", target: "pt", method: "pix", stage: "ready", payment: "paid", documents: [doc("certificate", 3, "valid")], events: ["created", "start_review", "document_reviewed", "confirm_quote", "record_payment", "verify_payment", "start_work", "mark_ready"] },
    { ...common, id: "FB-DEMO-007", received: "2026-12-30", urgent: true, service: "sworn", documents: [doc("certificate", 2)] },
    { ...common, id: "FB-DEMO-008", received: "2026-12-18", source: "en", target: "es", stage: "delivered", payment: "paid", documents: [doc("birth", 1, "valid")], events: ["created", "start_review", "document_reviewed", "confirm_quote", "record_payment", "verify_payment", "start_work", "mark_ready", "deliver"] },
  ];
}
export function orderMode(order: DemoOrder) {
  return order.service ? order.documents.some(d => d.apostille) ? "both" : "translation" : "apostille";
}
export function orderAmount(order: DemoOrder) {
  const pages = order.documents.reduce((n, d) => n + d.pages, 0);
  const apostilles = order.documents.filter(d => d.apostille).length;
  return estimate(pages, order.documents.length, order.service, false, defaults(order.currency), apostilles).total;
}
export function hasReviewIssue(order: DemoOrder) {
  return order.documents.some(d => d.review === "unreadable" || d.review === "original_required");
}
export function reviewComplete(order: DemoOrder) {
  return order.documents.length > 0 && order.documents.every(d => d.review === "valid") && !order.urgent;
}
export function availableActions(order: DemoOrder): Action[] {
  const result: Action[] = [];
  if (order.stage === "received") result.push("start_review");
  if (order.stage === "review") {
    if (reviewComplete(order) && (order.payment === "pending" || order.payment === "verification" || order.payment === "paid")) result.push("confirm_quote");
    if (hasReviewIssue(order) || order.urgent) result.push("ask_customer");
  }
  if (order.stage === "customer" && order.payment !== "refund_pending" && order.payment !== "refunded") result.push("review_again");
  if (["received", "review", "customer", "confirmed"].includes(order.stage) && !order.urgent) {
    if (order.payment === "pending") result.push("record_payment");
    if (order.payment === "verification") result.push("verify_payment");
  }
  if (order.stage === "confirmed" && order.payment === "paid" && reviewComplete(order)) result.push("start_work");
  if (order.stage === "working" && order.payment === "paid" && reviewComplete(order)) result.push("mark_ready");
  if (order.stage === "ready" && order.payment === "paid" && reviewComplete(order)) result.push("deliver");
  if (order.stage === "customer" && order.payment === "paid" && hasReviewIssue(order)) result.push("request_refund");
  if (order.stage === "customer" && order.payment === "refund_pending") result.push("finish_refund");
  if (["received", "review", "customer", "confirmed"].includes(order.stage) && (order.payment === "pending" || order.payment === "refunded")) result.push("cancel");
  return result;
}
export function changeDocument(order: DemoOrder, index: number, review: Review): DemoOrder {
  if (order.stage !== "review" || !Number.isInteger(index) || !order.documents[index] || !reviews.includes(review)) return order;
  if (review === "original_required" && !order.documents[index].apostille) return order;
  if (order.documents[index].review === review) return order;
  return { ...order, documents: order.documents.map((d, i) => i === index ? {...d, review} : d), events: [...order.events, "document_reviewed"] };
}
export function applyAction(order: DemoOrder, action: Action): DemoOrder {
  if (!availableActions(order).includes(action)) return order;
  const next = { ...order, events: [...order.events, action] as Event[] };
  switch (action) {
    case "start_review": next.stage = "review"; break;
    case "ask_customer": next.stage = "customer"; break;
    case "review_again": next.stage = "review"; next.documents = order.documents.map(d => d.review === "valid" ? d : {...d, review: "pending"}); break;
    case "confirm_quote": next.stage = "confirmed"; break;
    case "record_payment": next.payment = "verification"; break;
    case "verify_payment": next.payment = "paid"; break;
    case "start_work": next.stage = "working"; break;
    case "mark_ready": next.stage = "ready"; break;
    case "deliver": next.stage = "delivered"; break;
    case "request_refund": next.payment = "refund_pending"; break;
    case "finish_refund": next.payment = "refunded"; break;
    case "cancel": next.stage = "cancelled"; break;
  }
  return next;
}
export function demoWorkflowEnabled(env: NodeJS.ProcessEnv) {
  return env.NEXT_PUBLIC_FOURBRIDGES_DEMO === "1" && env.VERCEL_ENV !== "production";
}
