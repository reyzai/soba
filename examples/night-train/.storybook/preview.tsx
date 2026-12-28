import type { Preview } from '@storybook/react-vite';

import { markText } from '@soba/bridge/mark-text';

import { LOCALES, onTranslate, setLocale } from '#src/messages.ts';
import '#src/app.css';

// Tells the board which message each text shows, so a person can change it there.
onTranslate((text, key) => markText(text, { catalog: 'dormer', key }));

const preview: Preview = {
  beforeEach: ({ globals: { locale, theme } }) => {
    document.documentElement.classList.toggle('dark', theme === 'dark');

    const shown = LOCALES.find((name) => name === locale) ?? 'en';

    setLocale(shown);
    document.documentElement.lang = shown;
  },

  globalTypes: {
    locale: { toolbar: { icon: 'globe', items: [...LOCALES], title: 'Language' } },
    theme: { toolbar: { icon: 'mirror', items: ['light', 'dark'], title: 'Theme' } },
  },

  initialGlobals: { locale: 'en', theme: 'light' },

  parameters: {
    layout: 'fullscreen',

    options: {
      storySort: {
        order: [
          'Book',
          ['Search', 'Route', 'Cabin', 'Checkout'],
          'Travel',
          ['Trips', 'Ticket'],
          'On board',
          ['Where we are', 'Breakfast', 'Wake-up call'],
        ],
      },
    },
  },
};

export default preview;
