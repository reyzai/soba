import type { Preview } from '@storybook/react-vite';

import { isLocale, overwriteGetLocale } from '#src/paraglide/runtime.js';
import '#src/app.css';

const preview: Preview = {
  beforeEach: ({ globals: { locale, theme } }) => {
    document.documentElement.classList.toggle('dark', theme === 'dark');

    if (isLocale(locale)) {
      overwriteGetLocale(() => locale);
      document.documentElement.lang = locale;
    }
  },

  globalTypes: {
    locale: { toolbar: { icon: 'globe', items: ['en', 'de'], title: 'Language' } },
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
