import { z } from 'zod';

import { findProjectId } from '#server/project-board.ts';

import type { ScreenSize } from './screen-size.ts';

import { readBoardInAddress } from './boards.ts';
import { config } from './config.ts';
import { readSavedChoice, saveChoice } from './saved-choice.ts';
import { describeSize, parseSizeName, toPresetSize } from './screen-size.ts';
import { THEMES } from './themes.ts';

// A saved view, a link and the board of another person hold the name of the size.
const SCREEN_SIZE = z.codec(z.string(), z.custom<ScreenSize>(), {
  decode: (name, context) => {
    const size = parseSizeName(name);

    if (size === undefined) {
      context.issues.push({ code: 'custom', input: name, message: 'No screen has this size.' });

      return z.NEVER;
    }

    return size;
  },
  encode: ({ name }) => name,
});

// The name as this board writes it, also when an older board wrote it in another way.
export const SIZE_NAME = SCREEN_SIZE.transform(({ name }) => name);

export const VIEW = z.object({
  locale: z.enum(config.locales),
  theme: z.enum(THEMES.map(({ value }) => value)),
  viewport: SCREEN_SIZE,
});

// How the board shows each state.
export type View = z.infer<typeof VIEW>;

// What differs between the cards of one state side by side: a part of the view, or the version.
export const SIDE_BY_SIDE = z.enum([...VIEW.keyof().options, 'version']);

export type SideBySide = z.infer<typeof SIDE_BY_SIDE>;

const VIEW_CHOICES = VIEW.partial();

// The parts of the view that the person chose. The browser keeps them between visits.
export type ViewChoices = z.infer<typeof VIEW_CHOICES>;

// Whether two views have the same language, theme or size. The full height is the same size.
export function hasSamePart(one: View, other: View, part: keyof View): boolean {
  return part === 'viewport'
    ? describeSize(one.viewport) === describeSize(other.viewport)
    : one[part] === other[part];
}

export function toView(choices: ViewChoices, systemTheme: View['theme']): View {
  return {
    locale: choices.locale ?? config.locales[0],
    theme: choices.theme ?? systemTheme,
    viewport: choices.viewport ?? toPresetSize(config.viewports[0], false),
  };
}

// Another project has other languages and sizes.
function toStorageKey(): string {
  const projectId = findProjectId(readBoardInAddress() ?? '');

  return projectId === null ? 'soba-view-choices' : `soba-view-choices:${projectId}`;
}

export function readViewChoices(): ViewChoices {
  return readSavedChoice(VIEW_CHOICES, toStorageKey()) ?? {};
}

export function saveViewChoices(choices: ViewChoices): void {
  saveChoice(toStorageKey(), JSON.stringify(z.encode(VIEW_CHOICES, choices)));
}
