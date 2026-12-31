import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';

import { addConfigToPage } from '#server/config-page.ts';

import { CACHE_FOLDER } from './cache-folder.ts';
import { ChangedStates } from './compare/changed-states.ts';
import { LocalChangesApi } from './compare/local-changes-api.ts';
import { BoardMoments } from './compare/moments.ts';
import { readConfigFile } from './config-file.ts';
import { listStorybooks } from './configured-storybooks.ts';
import { followSources } from './follow-sources.ts';
import { findGitRepository } from './git-repository.ts';
import { listenOnNextPort } from './listen-on-free-port.ts';
import { LocalComments } from './local-comments.ts';
import { sendFile } from './send-file.ts';
import { StoryServer } from './story-server.ts';
import { StorybookBuilds } from './storybook-builds.ts';

interface StartOptions {
  // The folder of the built board.
  readonly client: string;
  // The first one to try.
  readonly port: number;
  // How long the files rest before a build.
  readonly restMs: number;
}

// Lets the board ask what changed since an earlier build.
async function openChanges(stories: StoryServer, outputFolder: string): Promise<ChangedStates> {
  const moments = await BoardMoments.open(outputFolder);

  const changes = new ChangedStates({
    hasBoard: (): boolean => stories.hasBoard,
    moments,
    onStep: (scope): void => {
      stories.sendChangeStep(scope);
    },
    outputFolder,
    readSettings: readConfigFile,
    serveBuild: stories.serveEarlierBuild,
  });

  stories.setChanges(new LocalChangesApi(changes, moments));

  return changes;
}

/*
 * The board of this computer, without a server of a team. It serves files and holds none of them. A build
 * runs now, and after each change of the sources, until somebody ends the command.
 */
export async function startBoard({ client, port, restMs }: StartOptions): Promise<void> {
  const [{ config, folder }, repository, template] = await Promise.all([
    readConfigFile(),
    findGitRepository(),
    readFile(path.join(client, 'index.html'), 'utf-8'),
  ]);

  const outputFolder = path.join(folder, CACHE_FOLDER);
  const stories = new StoryServer(folder, await LocalComments.open(folder));
  const changes = await openChanges(stories, outputFolder);

  const builds = new StorybookBuilds({
    listNeeded: async (): Promise<ReadonlySet<string>> => changes.listNeeded(),
    onShow: (build): void => {
      stories.show(build);
      changes.addBuild(build);

      process.stderr.write(
        build.isOutdated
          ? `The board shows the last build of ${build.prefix}. A new one follows.\n`
          : `The board shows the build of ${build.prefix}.\n`,
      );
    },
    outputFolder,
  });

  // A build is no source of the next one, also in a project whose Git does not ignore the packages.
  await mkdir(outputFolder, { recursive: true });
  await writeFile(path.join(outputFolder, '.gitignore'), '*\n');

  let page = addConfigToPage(template, config);

  const server = createServer((request, response) => {
    stories.answer(request, response, () => {
      if (request.url === '/' || request.url?.startsWith('/?') === true) {
        response.setHeader('content-type', 'text/html; charset=utf-8').end(page);
      } else {
        sendFile(request, response, { file: request.url ?? '/', folder: client });
      }
    });
  });

  const address = `http://localhost:${await listenOnNextPort(server, port)}`;

  changes.setAccess({ address, builds });
  process.stderr.write(`Your board: ${address}\n`);

  const [end] = await Promise.allSettled([
    followSources({
      builds,
      repository,
      restMs,
      // The settings can change too. The names, the sizes and the languages come with the next load of the page.
      run: async (): Promise<void> => {
        const configFile = await readConfigFile();

        page = addConfigToPage(template, configFile.config);
        await builds.buildChanged(listStorybooks(configFile));
      },
    }),
  ]);

  await changes.stop();
  server.closeAllConnections();
  server.close();
  await once(server, 'close');

  if (end.status === 'rejected') {
    throw end.reason;
  }

  process.kill(process.pid, end.value);
}
