import { afterEach, describe, expect, it } from 'vitest';

import { MAX_HUE, watchSettings } from '#src/settings.ts';

import { createContrastMeter } from './measure-contrast.ts';

const TEXT_CONTRAST = 4.5;
const HUE_COUNT = 24;
const HUES = Array.from({ length: HUE_COUNT }, (_none, step) => (step * MAX_HUE) / HUE_COUNT);

const [BOARD_PAGE = ''] = Object.values(
  import.meta.glob<string>('/index.html', { eager: true, import: 'default', query: '?raw' }),
);

const GROUNDS = [
  ['--window'],
  ['--window', '--surface-hover'],
  ['--window', '--surface-raised'],
  ['--window', '--surface-raised-hover'],
  ['--surface-panel'],
  ['--surface-panel', '--surface-raised'],
  ['--surface-panel', '--surface-control'],
];

const TEXTS = ['--text', '--text-quiet', '--icon', '--accent-ring'];

const root = document.documentElement;

// Runs the script that the page has before its styles, as the browser does.
function runFirstScript(): void {
  const script = document.createElement('script');
  const page = new DOMParser().parseFromString(BOARD_PAGE, 'text/html');

  script.textContent = page.querySelector('script:not([src])')?.textContent ?? '';
  document.head.append(script);
  script.remove();
}

interface SavedColor {
  readonly appearance: string;
  readonly hue: number | null;
  readonly tintPercent: number;
}

function openSavedColor(settings: SavedColor): void {
  localStorage.setItem('soba-settings', JSON.stringify(settings));
  runFirstScript();
}

function readWindowColor(): string {
  return getComputedStyle(document.body).backgroundColor;
}

// The settings read what is saved after a change in another window.
watchSettings();

afterEach(() => {
  delete root.dataset['appearance'];
  delete root.dataset['tinted'];
  root.removeAttribute('style');
});

describe('Each text keeps its contrast on every color of the app', () => {
  it.for(['light', 'dark'])('in the %s look', (appearance) => {
    const measureContrast = createContrastMeter();

    for (const hue of HUES) {
      openSavedColor({ appearance, hue, tintPercent: 100 });

      for (const ground of GROUNDS) {
        for (const text of TEXTS) {
          expect(
            measureContrast(text, ground),
            `${text} on ${ground.join(', ')}, ${hue}`,
          ).toBeGreaterThan(TEXT_CONTRAST);
        }
      }

      expect(measureContrast('--primary-foreground', ['--accent-fill'])).toBeGreaterThan(
        TEXT_CONTRAST,
      );
    }
  });
});

it('has the saved color before the first paint, and the greys of macOS without one', () => {
  openSavedColor({ appearance: 'light', hue: null, tintPercent: 60 });

  const neutral = readWindowColor();

  openSavedColor({ appearance: 'light', hue: 150, tintPercent: 60 });

  expect(readWindowColor()).not.toBe(neutral);
  expect(root.dataset['tinted']).toBe('');
});

it.for([
  { hue: 400, tintPercent: 60 },
  { hue: 'red', tintPercent: 60 },
  { hue: 150, tintPercent: 400 },
  { appearance: 'purple', hue: 150, tintPercent: 20 },
  { areCommentsShown: 'yes', hue: 150, tintPercent: 20 },
])('has the same color before the first paint as the settings, also from %o', (saved) => {
  localStorage.setItem('soba-settings', JSON.stringify(saved));
  runFirstScript();

  const { appearance, tinted } = root.dataset;
  const first = { appearance, style: root.style.cssText, tinted };

  globalThis.dispatchEvent(new StorageEvent('storage', { key: 'soba-settings' }));

  expect(first).toStrictEqual({
    appearance: root.dataset['appearance'],
    style: root.style.cssText,
    tinted: root.dataset['tinted'],
  });
});

it('opens in the greys of macOS when the saved text is damaged', () => {
  localStorage.setItem('soba-settings', '{"hue":');
  runFirstScript();

  expect(root.dataset['tinted']).toBeUndefined();
});
