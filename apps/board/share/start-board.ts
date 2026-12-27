import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import sirv from 'sirv';

import { addConfigToPage } from '#server/config-page.ts';

import { readConfigFile } from './config-file.ts';
import { listStorybooks } from './configured-storybooks.ts';
import { followSources } from './follow-sources.ts';
import { listenOnNextPort } from './listen-on-free-port.ts';
import { StoryServer } from './story-server.ts';
import { StorybookBuilds } from './storybook-builds.ts';

// Git ignores it in each project with packages, and the builds stay for the next start.
const CACHE = 'node_modules/.cache/soba';

interface StartOptions {
  // The folder of the built board.
  readonly client: string;
  // The first one to try.
  readonly port: number;
  // How long the files rest before a build.
  readonly restMs: number;
}

/*
 * The board of this computer, without a server of a team. It serves files and holds none of them. A build
 * runs now, and after each change of the sources, until somebody ends the command.
 */
export async function startBoard({ client, port, restMs }: StartOptions): Promise<void> {
  const [configFile, template] = await Promise.all([
    readConfigFile(),
    readFile(path.join(client, 'index.html'), 'utf-8'),
  ]);

  const serveClient = sirv(client, { dev: true });
  const stories = new StoryServer(configFile.folder);

  const builds = new StorybookBuilds(listStorybooks(configFile), {
    onBuild: (storybook): void => {
      stories.show(storybook);
      process.stderr.write(`The board shows the build of ${storybook.prefix}.\n`);
    },
    outputFolder: path.join(configFile.folder, CACHE),
  });

  let page = addConfigToPage(template, configFile.config);

  const server = createServer((request, response) => {
    stories.answer(request, response, () => {
      if (request.url === '/' || request.url?.startsWith('/?') === true) {
        response.setHeader('content-type', 'text/html; charset=utf-8').end(page);
      } else {
        serveClient(request, response);
      }
    });
  });

  const address = `http://localhost:${await listenOnNextPort(server, port)}`;

  process.stderr.write(`Your board: ${address}\n`);

  const signal = await followSources({
    builds,
    restMs,
    // The names, the sizes and the languages come with the next load of the page.
    run: async (): Promise<void> => {
      const { config } = await readConfigFile();

      page = addConfigToPage(template, config);
      await builds.buildChanged();
    },
  });

  server.closeAllConnections();
  server.close();
  await once(server, 'close');
  process.kill(process.pid, signal);
}
