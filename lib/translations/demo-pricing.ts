// Demonstration only. Replace with server-validated, approved rates before production.
export const demoRates = { standard: 2500, certified: 3500, sworn: 4500 } as const;
export type Service = keyof typeof demoRates;
export const languages = ["", "pt", "es", "en", "fr", "it", "de", "ru", "ar", "zh"] as const;
export const maxFiles = 8;
export const maxFileBytes = 10 * 1024 * 1024;
export const maxPagesPerFile = 200;

export function getDemoQuote(pages: number, service: Service, urgent: boolean) {
  const subtotal = pages * demoRates[service];
  const surcharge = urgent ? Math.round(subtotal * 0.3) : 0;
  return { subtotal, surcharge, total: subtotal + surcharge };
}
