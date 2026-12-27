import { z } from 'zod';

// No Storybook has a dot in its prefix, so this never hides one.
export const SETTINGS_FOLDER_PATH = '/settings-folder.json';

// Tells which project the board on this computer shows, because each worktree can run its own.
export const SETTINGS_FOLDER = z.object({ folder: z.string() });

export type SettingsFolder = z.infer<typeof SETTINGS_FOLDER>;
