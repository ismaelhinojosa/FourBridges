import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { adminLocale } from "@/lib/admin/access-policy";
import { demoWorkflowEnabled } from "@/lib/admin/demo-workflow";
import RequestWorkbench from "./RequestWorkbench";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Gestión de solicitudes · Demo | Four Bridges", robots: { index: false, follow: false } };

export default async function DemoOrdersPage({ params }: { params: Promise<{ locale: string }> }) {
  // Synthetic demo is not the authenticated administration route.
  if (!demoWorkflowEnabled(process.env)) notFound();
  return <RequestWorkbench locale={adminLocale((await params).locale)} />;
}
