import type { Preview } from '@storybook/react-vite';

import { markText } from '@soba/bridge/mark-text';

import { onTranslate, setLocale } from '#src/messages.ts';
import '#src/app.css';

const LOCALES = ['en', 'de'] as const;

// Tells the board which message each text shows, so a person can change it there.
onTranslate((text, key) => markText(text, { catalog: 'shop', key }));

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
          'Shop',
          ['Products', 'Product', 'Cart', 'Checkout'],
          'Account',
          ['Orders', 'Order'],
        ],
      },
    },
  },
};

export default preview;
