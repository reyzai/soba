import { expect, it } from 'vitest';

import type { Screen } from './screens.ts';

import { listStateHrefs, toFolderTree } from './folder-tree.ts';
import { toStateHref } from './place.ts';

function toScreen(path: readonly string[], states: readonly string[]): Screen {
  return {
    path,
    states: states.map((name) => ({ hasPresses: false, id: name, name, url: '' })),
    build: 0,
  };
}

it('counts the states of every page inside a folder', () => {
  const tree = toFolderTree([
    toScreen(['Settings', 'Members', 'Invites'], ['Default', 'Loading']),
    toScreen(['Settings', 'Teams'], ['Default']),
  ]);

  expect(tree.flatMap((node) => listStateHrefs(node))).toStrictEqual([
    toStateHref('Settings / Members / Invites', 'Default'),
    toStateHref('Settings / Members / Invites', 'Loading'),
    toStateHref('Settings / Teams', 'Default'),
  ]);
});
