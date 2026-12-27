import type { ClassValue } from 'clsx';

import { clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Tailwind-merge reads an unknown `text-*` size as a colour and drops it beside `text-foreground`.
// It also keeps an unknown `rounded-*` beside a known one, so the CSS order picks the radius.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      radius: ['panel'],
      // The desktop window's macOS and Windows sizes live in `apps/desktop/src/app.css`.
      text: [
        'display',
        'headline',
        'prose-heading',
        'macos-body',
        'macos-callout',
        'macos-large-title',
        'macos-mono',
        'macos-subheadline',
        'macos-title-1',
        'macos-title-3',
        'paragraph-0-8125rem',
        'paragraph-0-8rem',
        'windows-body',
        'windows-button',
        'windows-caption',
        'windows-subtitle',
        'windows-title',
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
