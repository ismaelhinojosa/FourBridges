"use client";
import { useState } from "react";
import styles from "@/components/sections/translations/quote/quote.module.css";
import type { AdminLocale } from "@/lib/admin/access-policy";

export default function AdminButton({ locale, signOut, label, error, disabled = false, returnPath }: {
  locale: AdminLocale; signOut?: boolean; label: string; error: string; disabled?: boolean; returnPath: string;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function submit() {
    setBusy(true); setFailed(false);
    try {
      const response = await fetch(signOut ? "/api/auth/sign-out" : "/api/auth/sign-in/social", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify(signOut ? {} : { locale }),
      });
      if (!response.ok) throw new Error();
      if (signOut) { window.location.replace(returnPath); return; }
      const result = await response.json();
      const url = new URL(result.url);
      if (url.origin !== "https://accounts.google.com" || url.pathname !== "/o/oauth2/v2/auth") throw new Error();
      window.location.assign(url.href);
    } catch { setFailed(true); setBusy(false); }
  }
  return <div>
    <button className={signOut ? styles.secondary : styles.primary} type="button" disabled={disabled || busy} aria-busy={busy} onClick={submit}>
      {signOut ? null : <span aria-hidden="true" style={{ fontSize: "1.1rem", fontWeight: 800 }}>G</span>}{label}
    </button>
    {failed && <p role="alert" className={styles.description}>{error}</p>}
  </div>;
}
