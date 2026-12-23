"use client";

import { useMemo, useSyncExternalStore } from "react";
import { defaultPricing, parseDemoPricing, type DemoPricing } from "./demo-pricing";

const key = "fourbridges:translation-demo:pricing:v1";
const eventName = "fourbridges:demo-pricing";
export const demoEnabled = process.env.NEXT_PUBLIC_FOURBRIDGES_DEMO === "1";
const empty = "";

function snapshot() {
  if (!demoEnabled) return empty;
  try { return localStorage.getItem(key) ?? empty; }
  catch { return empty; }
}
function subscribe(notify: () => void) {
  function handle(event: StorageEvent) { if (event.key === key || event.key === null) notify(); }
  window.addEventListener("storage", handle);
  window.addEventListener(eventName, notify);
  return () => {
    window.removeEventListener("storage", handle);
    window.removeEventListener(eventName, notify);
  };
}
export function useDemoPricing(): DemoPricing {
  const raw = useSyncExternalStore(subscribe, snapshot, () => empty);
  return useMemo(() => {
    try { return parseDemoPricing(JSON.parse(raw)) ?? defaultPricing; }
    catch { return defaultPricing; }
  }, [raw]);
}
export function saveDemoPricing(pricing: DemoPricing): boolean {
  const valid = parseDemoPricing(pricing);
  if (!demoEnabled || !valid) return false;
  try {
    localStorage.setItem(key, JSON.stringify(valid));
    window.dispatchEvent(new Event(eventName));
    return true;
  } catch { return false; }
}
