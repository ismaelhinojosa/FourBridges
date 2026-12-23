import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import TranslationPricingAdmin from "@/components/sections/translations/quote/TranslationPricingAdmin";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("translationQuote.admin");
  return { title: `${t("title")} | Four Bridges`, robots: { index: false, follow: false } };
}

export default function PricingAdminPage() {
  // Local configuration only, in the designated demo environment.
  // This route is NOT a production authentication mechanism.
  if (process.env.NEXT_PUBLIC_FOURBRIDGES_DEMO !== "1") notFound();
  return <TranslationPricingAdmin />;
}
