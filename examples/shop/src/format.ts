import { getLocale } from '#src/paraglide/runtime.js';

const EUROS = { currency: 'EUR', style: 'currency' } as const;
const LONG_DATE = { dateStyle: 'long', timeZone: 'UTC' } as const;

const DATE_FORMATS = {
  de: new Intl.DateTimeFormat('de', LONG_DATE),
  en: new Intl.DateTimeFormat('en', LONG_DATE),
};

const PRICE_FORMATS = {
  de: new Intl.NumberFormat('de', EUROS),
  en: new Intl.NumberFormat('en', EUROS),
};

export function formatPrice(price: number): string {
  return PRICE_FORMATS[getLocale()].format(price);
}

export function formatDate(date: string): string {
  return DATE_FORMATS[getLocale()].format(new Date(date));
}
