import type { OpenProject } from './open-project.ts';

import { config } from './config.ts';

// The project of the board on a computer. The settings name it, because no server lists it.
export const LOCAL_PROJECT: OpenProject['project'] = {
  hasNamesake: false,
  id: config.project ?? null,
  name: config.name,
  symbol: config.symbol ?? null,
};
