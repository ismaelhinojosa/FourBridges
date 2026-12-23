import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import TranslationQuote from "@/components/sections/translations/quote/TranslationQuote";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("translationQuote");
  return { title: `${t("title")} | Four Bridges`, robots: { index: false, follow: false } };
}

export default function QuotePage() {
  return <TranslationQuote />;
}
