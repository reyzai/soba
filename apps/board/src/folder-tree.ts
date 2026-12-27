import type { Screen } from './screens.ts';

import { toStateHref, toTitle } from './place.ts';

export interface ScreenNode {
  readonly name: string;
  readonly screen: Screen;
  readonly title: string;
}

export interface FolderNode {
  readonly children: readonly TreeNode[];
  readonly name: string;
  readonly title: string;
}

export type TreeNode = FolderNode | ScreenNode;

// Settings, then Members, then Invites. Every folder on the way is shared.
export function toFolderTree(screens: readonly Screen[], depth = 0): readonly TreeNode[] {
  const byName = Map.groupBy(screens, ({ path }) => path[depth] ?? '');

  return [...byName].flatMap(([name, group]) => {
    const title = toTitle(group[0]?.path.slice(0, depth + 1) ?? []);
    const screen = group.find(({ path }) => path.length === depth + 1);
    const inside = group.filter(({ path }) => path.length > depth + 1);
    const nodes: TreeNode[] = [];

    if (screen !== undefined) {
      nodes.push({ name, screen, title });
    }

    if (inside.length > 0) {
      nodes.push({ children: toFolderTree(inside, depth + 1), name, title });
    }

    return nodes;
  });
}

// The links to all states of a screen, or of every screen in a folder.
export function listStateHrefs(node: TreeNode): readonly string[] {
  return 'children' in node
    ? node.children.flatMap((child) => listStateHrefs(child))
    : node.screen.states.map(({ name }) => toStateHref(node.title, name));
}

// A screen and each folder on the way to it.
export function listTitlesOnPath(path: Screen['path']): readonly string[] {
  return path.map((_name, depth) => toTitle(path.slice(0, depth + 1)));
}
