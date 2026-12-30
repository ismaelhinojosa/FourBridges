import type { Metadata } from "next";
import { headers } from "next/headers";
import { adminAccess, getAdminSession } from "@/lib/admin/auth";
import { adminLocale, adminPath } from "@/lib/admin/access-policy";
import { demoWorkflowEnabled } from "@/lib/admin/demo-workflow";
import { currencies, defaults } from "@/lib/translations/demo-pricing";
import AdminButton from "./AdminButton";
import Container from "@/components/ui/Container";
import styles from "@/components/sections/translations/quote/quote.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Administración | Four Bridges", robots: { index: false, follow: false } };

const copy = {
  es: { title: "Administración", subtitle: "Acceso privado para el equipo de Four Bridges.", login: "Iniciar sesión con Google", off: "Acceso pendiente de configuración", offDetail: "Este entorno no permite iniciar sesión hasta que se configure Google y las cuentas autorizadas. No se pueden consultar documentos ni pagos.", only: "Solo cuentas expresamente autorizadas por Four Bridges.", fail: "No se pudo iniciar o cerrar la sesión. Verifica tu cuenta autorizada e inténtalo de nuevo.", dashboard: "Panel privado", account: "Cuenta autorizada", rates: "Tarifas de referencia", service: "Servicio", names: ["Traducción estándar / pág.", "Traducción certificada / pág.", "Traducción jurada / pág.", "Apostilla / documento"], pending: "Solo lectura. Los cambios de tarifas, expedientes y pagos aún no están conectados.", logout: "Cerrar sesión", demo: "Abrir simulador de tarifas (no privado)", note: "Sesión limitada a 30 minutos." },
  en: { title: "Administration", subtitle: "Private access for the Four Bridges team.", login: "Sign in with Google", off: "Access awaiting configuration", offDetail: "Sign-in is unavailable until Google and the authorized accounts are configured. Documents and payments cannot be accessed.", only: "Only accounts expressly authorized by Four Bridges.", fail: "Could not sign in or out. Check your authorized account and try again.", dashboard: "Private dashboard", account: "Authorized account", rates: "Reference rates", service: "Service", names: ["Standard translation / page", "Certified translation / page", "Sworn translation / page", "Apostille / document"], pending: "Read-only. Rate changes, orders and payments are not connected yet.", logout: "Sign out", demo: "Open pricing simulator (not private)", note: "Session limited to 30 minutes." },
  pt: { title: "Administração", subtitle: "Acesso privado para a equipe da Four Bridges.", login: "Entrar com Google", off: "Acesso aguardando configuração", offDetail: "O acesso está indisponível até configurar o Google e as contas autorizadas. Não é possível consultar documentos ou pagamentos.", only: "Somente contas expressamente autorizadas pela Four Bridges.", fail: "Não foi possível iniciar ou encerrar a sessão. Verifique a sua conta autorizada e tente novamente.", dashboard: "Painel privado", account: "Conta autorizada", rates: "Tarifas de referência", service: "Serviço", names: ["Tradução padrão / pág.", "Tradução certificada / pág.", "Tradução juramentada / pág.", "Apostila / documento"], pending: "Somente leitura. Alterações de tarifas, pedidos e pagamentos ainda não estão conectados.", logout: "Sair", demo: "Abrir simulador de tarifas (não privado)", note: "Sessão limitada a 30 minutos." },
};

export default async function AdminPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ error?: string }> }) {
  const locale = adminLocale((await params).locale);
  const t = copy[locale];
  const h = await headers();
  const configured = !!adminAccess(h);
  const session = configured ? await getAdminSession(h) : null;
  const error = (await searchParams).error;
  const path = adminPath(locale);
  const demo = process.env.NEXT_PUBLIC_FOURBRIDGES_DEMO === "1";
  const workflowDemo = demoWorkflowEnabled(process.env);
  const workflowLabel = locale === "es" ? "Simulador de gestión de solicitudes" : locale === "pt" ? "Simulador de gestão de solicitações" : "Request management simulator";
  return <section className={styles.root}><Container>
    <div className={styles.hero}><div><h1>{session ? t.dashboard : t.title}</h1><p>{t.subtitle}</p></div></div>
    <div className={styles.panel} style={{ maxWidth: session ? "100%" : 570, margin: "1.5rem auto" }}>
      {session ? <>
        <h2>{t.account}</h2><p className={styles.description}>{session.user.email} · {t.note}</p>
        <AdminButton locale={locale} label={t.logout} error={t.fail} signOut returnPath={path}/>
        <h2 style={{ marginTop: "2rem" }}>{t.rates}</h2>
        <p className={styles.description}>{t.pending}</p>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", textAlign: "left", borderCollapse: "collapse" }}>
            <thead><tr><th scope="col">{t.service}</th>{currencies.map(currency => <th scope="col" key={currency}>{currency}</th>)}</tr></thead>
            <tbody>{t.names.map((name, i) => <tr key={name}><th scope="row" style={{ padding: ".8rem .5rem .8rem 0", borderTop: "1px solid #e8e4ed" }}>{name}</th>{currencies.map(currency => {
              const pricing = defaults(currency);
              const cents = [pricing.rates.standard.cents, pricing.rates.certified.cents, pricing.rates.sworn.cents, pricing.apostille][i];
              return <td key={currency} style={{ padding: ".8rem .5rem", borderTop: "1px solid #e8e4ed", whiteSpace: "nowrap" }}>{new Intl.NumberFormat(locale, { style: "currency", currency }).format(cents / 100)}</td>;
            })}</tr>)}</tbody>
          </table>
        </div>
      </> : <>
        <h2>{configured ? t.only : t.off}</h2>
        <p className={styles.description}>{configured ? t.note : t.offDetail}</p>
        {error && <p role="alert" className={styles.demoNotice}>{t.fail}</p>}
        <AdminButton locale={locale} label={t.login} error={t.fail} disabled={!configured} returnPath={path} />
      </>}
      {workflowDemo && <p style={{ marginTop: "1.5rem" }}><a className={styles.primary} href={path + "/demo"}>{workflowLabel} →</a></p>}
      {demo && <p style={{ marginTop: "1.5rem" }}><a className={styles.backLink} href={path.replace(/\/admin$/, "") + "/services/translations/quote/admin"}>{t.demo} →</a></p>}
    </div>
  </Container></section>;
}
