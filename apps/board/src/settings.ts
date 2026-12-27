import { z } from 'zod';

import { ExternalStore, useExternalStore } from './external-store.ts';
import { readSavedChoice, saveChoice } from './saved-choice.ts';

// `index.html` reads it too, before the first paint.
const STORAGE_KEY = 'soba-settings';

export const MAX_HUE = 360;
export const MAX_TINT_PERCENT = 100;

export const APPEARANCES = [
  { label: 'System', value: 'system' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
] as const;

export type Appearance = (typeof APPEARANCES)[number]['value'];

const SETTINGS = z.object({
  // The look of the board itself. The pages have a theme of their own.
  appearance: z.enum(APPEARANCES.map(({ value }) => value)),
  areCommentsShown: z.boolean(),
  areCursorsShown: z.boolean(),
  // The colour of the app, as an angle. Without one the app has the greys of macOS.
  hue: z.number().min(0).max(MAX_HUE).nullable(),
  isMyCursorShown: z.boolean(),
  // How strongly the colour goes into the window.
  tintPercent: z.number().min(0).max(MAX_TINT_PERCENT),
});

type Settings = z.infer<typeof SETTINGS>;

const DEFAULT_SETTINGS: Settings = {
  appearance: 'system',
  areCommentsShown: true,
  areCursorsShown: true,
  hue: null,
  isMyCursorShown: true,
  tintPercent: 60,
};

// Each value is checked alone, as in `index.html`, so a broken one takes no other away.
function readSettings(): Settings {
  const saved = readSavedChoice(z.record(z.string(), z.unknown()), STORAGE_KEY) ?? {};

  const readable = Object.entries(saved).filter(
    ([name, value]) => SETTINGS.safeParse({ ...DEFAULT_SETTINGS, [name]: value }).success,
  );

  return SETTINGS.parse({ ...DEFAULT_SETTINGS, ...Object.fromEntries(readable) });
}

// `app.css` and `theme.css` read the attribute. Without it the board follows the system.
function showAppearance({ appearance }: Settings): void {
  if (appearance === 'system') {
    delete document.documentElement.dataset['appearance'];
  } else {
    document.documentElement.dataset['appearance'] = appearance;
  }
}

// `@soba/theme` makes the shades from both.
function showColor({ hue, tintPercent }: Settings): void {
  const { dataset, style } = document.documentElement;

  if (hue === null) {
    delete dataset['tinted'];
    style.removeProperty('--hue');
    style.removeProperty('--tint');
  } else {
    dataset['tinted'] = '';
    style.setProperty('--hue', String(hue));
    style.setProperty('--tint', `${String(tintPercent)}%`);
  }
}

export const settings = new ExternalStore<Settings>(readSettings());

export function useSettings<Value>(select: (state: Settings) => Value): Value {
  return useExternalStore(settings, select);
}

// Shows them on the root element, and gives them to the components.
function applySettings(changed: Settings): void {
  showAppearance(changed);
  showColor(changed);
  settings.update(changed);
}

export function changeSettings(change: Partial<Settings>): void {
  const changed = { ...settings.state, ...change };

  saveChoice(STORAGE_KEY, JSON.stringify(changed));
  applySettings(changed);
}

// Another tab of this browser changes them too.
export function watchSettings(): void {
  globalThis.addEventListener('storage', ({ key }) => {
    if (key === STORAGE_KEY) {
      applySettings(readSettings());
    }
  });
}
