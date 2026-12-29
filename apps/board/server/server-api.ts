import { Hono } from 'hono';

import type { AppEnv } from '#server/middleware.ts';

import packageJson from '#package.json' with { type: 'json' };
import { findServerName, readConfig } from '#server/deployed-config.ts';
import { ProjectStore } from '#server/project-store.ts';

// The oldest Mac app that can show the board. Each older one asks for an update. Raise it with a change of the
// events or the attributes between the page and the app that an older app does not know.
const LOWEST_APP_VERSION = '0.1.0';

export const serverApi = new Hono<AppEnv>();

// The Mac app asks it after the sign-in, and takes a server without this answer for another website. So
// each server keeps the name. A command asks it for the default project, whose boards have no ID in their
// names. A server from before the projects has no such field. `soba share` asks whether it can hear of the new texts.
serverApi.get('/', async (context) => {
  const [config, defaultProject] = await Promise.all([
    readConfig(context.env),
    new ProjectStore(context.env).readDefaultId(),
  ]);

  return context.json({
    defaultProject,
    hasTextSocket: true,
    lowestAppVersion: LOWEST_APP_VERSION,
    name: findServerName(config, context.env),
    version: packageJson.version,
  });
});
