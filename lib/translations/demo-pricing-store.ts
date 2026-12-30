"use client";

import { useMemo, useSyncExternalStore } from "react";
import { defaults, type Currency, parseDemoPricing, type DemoPricing } from "./demo-pricing";

const key = "fourbridges:translation-demo:pricing:v2:";
const eventName = "fourbridges:demo-pricing";
export const demoEnabled = process.env.NEXT_PUBLIC_FOURBRIDGES_DEMO === "1";
const empty = "";

function snapshot(currency: Currency) {
  if (!demoEnabled) return empty;
  try { return localStorage.getItem(key + currency) ?? empty; }
  catch { return empty; }
}
function subscribe(notify: () => void) {
  function handle(event: StorageEvent) { if (event.key?.startsWith(key) || event.key === null) notify(); }
  window.addEventListener("storage", handle);
  window.addEventListener(eventName, notify);
  return () => {
    window.removeEventListener("storage", handle);
    window.removeEventListener(eventName, notify);
  };
}
export function useDemoPricing(currency: Currency): DemoPricing {
  const raw = useSyncExternalStore(subscribe, () => snapshot(currency), () => empty);
  return useMemo(() => {
    try { return parseDemoPricing(JSON.parse(raw)) ?? defaults(currency); }
    catch { return defaults(currency); }
  }, [raw, currency]);
}
export function saveDemoPricing(pricing: DemoPricing, currency: Currency): boolean {
  const valid = parseDemoPricing(pricing);
  if (!demoEnabled || !valid) return false;
  try {
    localStorage.setItem(key + currency, JSON.stringify(valid));
    window.dispatchEvent(new Event(eventName));
    return true;
  } catch { return false; }
}
