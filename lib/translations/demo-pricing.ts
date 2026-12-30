// Demonstration only. Replace with server-validated, approved rates before production.
export const demoRates = { standard: 2000, certified: 2000, sworn: 4000 } as const;
export type Service = keyof typeof demoRates;
export const services = Object.keys(demoRates) as Service[];
export const languages = ["", "pt", "es", "en", "fr", "it", "de", "ru", "ar", "zh"] as const;
export type Language = Exclude<typeof languages[number], "">;
export const availableLanguages = languages.filter((lang): lang is Language => lang !== "");
export type BillingUnit = "page" | "document";
export type DemoPricing = {
  rates: Record<Service, { cents: number; unit: BillingUnit }>;
  apostille: number;
  minimumCents: number;
  urgencyPercent: number;
  enabledLanguages: Language[];
};
export const confirmedUrgencyPercent = 20;
export const defaultPricing: DemoPricing = {
  rates: {
    standard: { cents: demoRates.standard, unit: "page" },
    certified: { cents: demoRates.certified, unit: "page" },
    sworn: { cents: demoRates.sworn, unit: "page" },
  },
  minimumCents: 0,
  apostille: 3000,
  urgencyPercent: confirmedUrgencyPercent,
  enabledLanguages: [...availableLanguages],
};
export const maxFiles = 10;
export const maxFileBytes = 15 * 1024 * 1024;
export const maxPagesPerFile = 200;

const integerBetween = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;

export function parseDemoPricing(value: unknown): DemoPricing | null {
  if (!value || typeof value !== "object") return null;
  const c = value as Partial<DemoPricing>;
  if (!integerBetween(c.apostille, 1, 1000000) || !integerBetween(c.minimumCents, 0, 1000000) || !integerBetween(c.urgencyPercent, 0, 100)
    || !Array.isArray(c.enabledLanguages) || c.enabledLanguages.length < 2
    || new Set(c.enabledLanguages).size !== c.enabledLanguages.length
    || !c.enabledLanguages.every(lang => availableLanguages.includes(lang))
    || !c.rates || typeof c.rates !== "object") return null;
  const rates = {} as DemoPricing["rates"];
  for (const service of services) {
    const rate = c.rates[service];
    if (!rate || !integerBetween(rate.cents, 1, 1000000) || !["page", "document"].includes(rate.unit)) return null;
    rates[service] = { cents: rate.cents, unit: rate.unit };
  }
  return { rates, apostille: c.apostille, minimumCents: c.minimumCents, urgencyPercent: c.urgencyPercent, enabledLanguages: [...c.enabledLanguages] };
}

export function calculateDemoQuote(pages: number, documents: number, service: Service, urgent: boolean, pricing: DemoPricing = defaultPricing) {
  const rate = pricing.rates[service];
  const count = rate.unit === "page" ? pages : documents;
  const base = count * rate.cents;
  const minimumAdjustment = count > 0 ? Math.max(0, pricing.minimumCents - base) : 0;
  const subtotal = base + minimumAdjustment;
  const surcharge = urgent ? Math.round(subtotal * pricing.urgencyPercent / 100) : 0;
  return { base, minimumAdjustment, subtotal, surcharge, total: subtotal + surcharge };
}

export function getDemoQuote(pages: number, service: Service, urgent: boolean) {
  const { subtotal, surcharge, total } = calculateDemoQuote(pages, 0, service, urgent);
  return { subtotal, surcharge, total };
}

export const currencies = ["EUR","USD","BRL"] as const;
export type Currency = typeof currencies[number];
export function defaults(currency: Currency): DemoPricing {
  if (currency !== "BRL") return defaultPricing;
  return { ...defaultPricing, apostille: 16000, rates: {
    standard: { cents: 10000, unit: "page" },
    certified: { cents: 10000, unit: "page" },
    sworn: { cents: 20000, unit: "page" },
  }};
}
export function estimate(pages: number, documents: number, service: Service | null, urgent: boolean, pricing: DemoPricing, count: number) {
  const part = calculateDemoQuote(service ? pages : 0, service ? documents : 0, service ?? "standard", !!service && urgent, pricing);
  const apostilles = count * pricing.apostille;
  return {...part, apostilles, total: part.total + apostilles};
}
export function deadline(category: string, pages: number, files: number) {
  if (category === "civil") return files <= 4 ? "week" : "ten";
  if (category === "text") return pages < 30 ? "seven" : pages === 30 ? "ten" : "fifteen";
  return "pending";
}
