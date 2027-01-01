import type { StoryServer } from '#share/story-server.ts';

import { readConfigFile } from '#share/config-file.ts';

import { ChangedStates } from './changed-states.ts';
import { LocalChangesApi } from './local-changes-api.ts';
import { BoardMoments } from './moments.ts';
import { UseStore } from './use-store.ts';

// Lets the board ask what changed since an earlier build.
export async function openLocalChanges(
  stories: StoryServer,
  outputFolder: string,
): Promise<ChangedStates> {
  const moments = await BoardMoments.open(outputFolder);

  const changes = new ChangedStates({
    hasBoard: (): boolean => stories.hasBoard,
    moments,
    onStep: (scope): void => {
      stories.sendChangeStep(scope);
    },
    findBuild: stories.findBuild,
    readSettings: readConfigFile,
    serveBuild: stories.serveEarlierBuild,
    uses: await UseStore.open(outputFolder),
  });

  stories.setChanges(new LocalChangesApi(changes, moments));

  return changes;
}
