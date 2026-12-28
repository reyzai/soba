import type { Locale } from '#src/messages.ts';

import { getLocale } from '#src/messages.ts';

const HOURS_PER_DAY = 24;
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = HOURS_PER_DAY * MINUTES_PER_HOUR;

const EUROS = { currency: 'EUR', maximumFractionDigits: 0, style: 'currency' } as const;
const DAY = { day: 'numeric', month: 'long', timeZone: 'UTC', weekday: 'long' } as const;
const SHORT_DAY = { day: 'numeric', month: 'short', timeZone: 'UTC', weekday: 'short' } as const;

const HOURS = { style: 'unit', unit: 'hour', unitDisplay: 'short' } as const;
const MINUTES = { style: 'unit', unit: 'minute', unitDisplay: 'short' } as const;

interface Formats {
  readonly day: Intl.DateTimeFormat;
  readonly hours: Intl.NumberFormat;
  readonly minutes: Intl.NumberFormat;
  readonly price: Intl.NumberFormat;
  readonly shortDay: Intl.DateTimeFormat;
}

function createFormats(tag: string): Formats {
  return {
    day: new Intl.DateTimeFormat(tag, DAY),
    hours: new Intl.NumberFormat(tag, HOURS),
    minutes: new Intl.NumberFormat(tag, MINUTES),
    price: new Intl.NumberFormat(tag, EUROS),
    shortDay: new Intl.DateTimeFormat(tag, SHORT_DAY),
  };
}

const FORMATS: Readonly<Record<Locale, Formats>> = {
  de: createFormats('de-DE'),
  en: createFormats('en-GB'),
  ja: createFormats('ja-JP'),
};

export function formatPrice(price: number): string {
  return FORMATS[getLocale()].price.format(price);
}

export function formatDay(date: string): string {
  return FORMATS[getLocale()].day.format(new Date(date));
}

export function formatShortDay(date: string): string {
  return FORMATS[getLocale()].shortDay.format(new Date(date));
}

function countMinutes(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);

  return hours * MINUTES_PER_HOUR + minutes;
}

/** The minutes from one time to the next one, over midnight too. */
export function measureNight(from: string, to: string): number {
  return (countMinutes(to) - countMinutes(from) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}

export function formatDuration(minutes: number): string {
  const formats = FORMATS[getLocale()];
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  const rest = minutes % MINUTES_PER_HOUR;
  const parts = [];

  if (hours > 0) {
    parts.push(formats.hours.format(hours));
  }

  if (rest > 0) {
    parts.push(formats.minutes.format(rest));
  }

  return parts.join(' ');
}
