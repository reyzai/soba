import type { Screen } from './screens.ts';

import { config } from './config.ts';
import { toTitle } from './place.ts';

export interface LinkedState {
  readonly screen: string;
  readonly state: string;
}

// Such a pattern takes every path below it.
const OPEN_END = '/*';

const ROUTES = Object.entries(config.routes);

function hasVariables(pattern: string): boolean {
  return /\/(?::|\*$)/u.test(pattern);
}

function dropLastSlash(path: string): string {
  return path.length > 1 ? path.replace(/\/$/u, '') : path;
}

// A part such as `:id` stands for one part of the path, and `*` at the end for all others.
function isMatch(pattern: string, path: string): boolean {
  const isOpen = pattern.endsWith(OPEN_END);
  const parts = (isOpen ? pattern.slice(0, -OPEN_END.length) : pattern).split('/');
  const pathParts = path.split('/');

  if (pathParts.length < parts.length || (!isOpen && pathParts.length !== parts.length)) {
    return false;
  }

  return parts.every((part, index) =>
    part.startsWith(':') ? pathParts[index] !== '' : part === pathParts[index],
  );
}

// A router can keep the page in the part after `#`. That one says more than the path before it.
function listPaths(path: string): readonly string[] {
  if (path.startsWith('#')) {
    return [path];
  }

  const { hash, pathname } = new URL(path, 'https://app.invalid');
  const ownPath = dropLastSlash(pathname);

  return hash === '' ? [ownPath] : [`${ownPath}${hash}`, hash, ownPath];
}

function findTarget(path: string): string | undefined {
  const paths = listPaths(path);

  // An exact path wins over one with a variable.
  const routes = ROUTES.toSorted(
    ([one], [other]) => Number(hasVariables(one)) - Number(hasVariables(other)),
  );

  for (const candidate of paths) {
    const route = routes.find(([pattern]) => isMatch(dropLastSlash(pattern), candidate));

    if (route !== undefined) {
      return route[1];
    }
  }

  return undefined;
}

// The state that the settings name for a path of the app: the first one of a page, or the one with this ID.
export function findLinkedState(path: string, screens: readonly Screen[]): LinkedState | null {
  const target = findTarget(path);

  for (const screen of screens) {
    const title = toTitle(screen.path);

    const state =
      title === target ? screen.states[0] : screen.states.find(({ id }) => id === target);

    if (state !== undefined) {
      return { screen: title, state: state.name };
    }
  }

  return null;
}
