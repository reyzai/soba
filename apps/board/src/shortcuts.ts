import type { CanvasAction } from '@soba/bridge';

import { isApplePlatform, KEY_ACTIONS, SHIFT_ACTIONS } from '@soba/bridge';

import { readSearchShortcut } from './read-search-shortcut.ts';

interface Shortcut {
  readonly keys: readonly string[];
  readonly label: string;
}

interface ShortcutGroup {
  readonly shortcuts: readonly Shortcut[];
  readonly title: string;
}

const KEY_SIGNS = new Map([
  ['Digit0', '0'],
  ['Digit1', '1'],
  ['KeyC', 'C'],
  ['KeyH', 'H'],
  ['arrowleft', '←'],
  ['arrowright', '→'],
]);

function toSign(key: string): string {
  return KEY_SIGNS.get(key) ?? key.toUpperCase();
}

// The keys of an action, from the maps that the canvas and the pages use. `=` is the key of `+` without Shift.
function listKeys(action: CanvasAction): readonly string[] {
  const plain = [...KEY_ACTIONS].filter(([key, value]) => value === action && key !== '=');
  const shifted = [...SHIFT_ACTIONS].filter(([, value]) => value === action);

  return [...plain.map(([key]) => toSign(key)), ...shifted.map(([key]) => `⇧${toSign(key)}`)];
}

function toShortcut(label: string, ...actions: readonly CanvasAction[]): Shortcut {
  return { keys: actions.flatMap((action) => listKeys(action)), label };
}

interface ShortcutsOptions {
  // Without a server nobody keeps a comment or a new text, so C and T do nothing there.
  readonly hasComments: boolean;
  readonly hasTexts: boolean;
}

export function listShortcuts({
  hasComments,
  hasTexts,
}: ShortcutsOptions): readonly ShortcutGroup[] {
  return [
    {
      title: 'Canvas',

      shortcuts: [
        toShortcut('Move the canvas', 'hand'),
        { keys: ['Space'], label: 'Move the canvas while you hold it' },
        toShortcut('Use the pages', 'interact'),
        ...(hasComments ? [toShortcut('Write a comment', 'comment')] : []),
        ...(hasTexts ? [toShortcut('Change a text', 'text')] : []),
        toShortcut('Zoom in and out', 'zoom-in', 'zoom-out'),
        toShortcut('Zoom to 100%', 'zoom-reset'),
        toShortcut('Fit all states', 'fit-all'),
        toShortcut('Full height', 'full-height'),
      ],
    },
    {
      title: 'Full view',

      shortcuts: [
        toShortcut('Open and leave the full view', 'full-screen'),
        toShortcut('Previous and next state', 'previous-state', 'next-state'),
        { keys: ['Esc'], label: 'Go one step back' },
      ],
    },
    {
      title: 'Board',

      shortcuts: [
        { keys: [readSearchShortcut()], label: 'Search' },
        ...(hasComments ? [toShortcut('Show or hide the comments', 'comments')] : []),
        { keys: [isApplePlatform() ? '⌘B' : 'Ctrl B'], label: 'Show or hide the sidebar' },
      ],
    },
  ];
}
