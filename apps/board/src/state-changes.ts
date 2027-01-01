import { VERSION_BASELINE } from '#server/baseline.ts';

import type { BoardVersion, Screen, ScreenState } from './screens.ts';

import { toPlaceHref, toStateHref, toTitle } from './place.ts';
import { readJson } from './screens.ts';
import { readVersionStories } from './version-stories.ts';

// The stories that one version is compared with.
export interface BaselineReading {
  // Null for a version with nothing before it.
  readonly baseline: BoardVersion | null;
  readonly screens: readonly Screen[];
  // The version that this is the baseline of.
  readonly version: BoardVersion;
}

type StateChange = 'changed' | 'new' | 'removed';

// What a page says about its state. Nobody knows yet if an unchecked one changed.
export type StateMark = StateChange | 'unchecked';

export interface BoardChanges {
  // The states as the baseline has them, by the ID of the state.
  readonly baselineStates: ReadonlyMap<string, ScreenState>;
  // The screens with a state that only the baseline has, each with those states alone.
  readonly removedScreens: readonly Screen[];
  // The Storybooks with a change of code that nearly every page of them uses.
  readonly sharedStorybooks: readonly string[];
  // The states that only one of the two versions has, and the ones whose code changed, by the ID of the state.
  readonly states: ReadonlyMap<string, StateChange>;
  // The states on both versions of which nobody knows yet if they changed.
  readonly uncheckedIds: ReadonlySet<string>;
}

// The answer for some of the states, or for all of them.
export interface ComparedStates {
  readonly changedIds: readonly string[];
  // Null when no state waits for its comparison.
  readonly checkedIds: readonly string[] | null;
}

const NO_COMPARISON: ComparedStates = { changedIds: [], checkedIds: null };

// `before` is the version of the same board to compare with. Without one, the server names the baseline.
export async function readBaseline(
  version: BoardVersion,
  before: string | null,
): Promise<BaselineReading> {
  const path = `/api/boards/${encodeURIComponent(version.board)}/versions/${version.version}/baseline`;

  const { baseline } =
    before === null
      ? await readJson(path, VERSION_BASELINE)
      : { baseline: { board: version.board, version: before } };

  if (baseline === null) {
    return { baseline, screens: [], version };
  }

  const { problem, screens } = await readVersionStories({ ...baseline, build: 0 });

  // Without all stories of the baseline, a state that it has would look new.
  if (problem !== null) {
    throw new Error(`Some stories of ${baseline.board} did not load.`);
  }

  return { baseline, screens, version };
}

// The screens with such a state, each with those states alone.
function pickScreens(
  screens: readonly Screen[],
  isPicked: (state: ScreenState) => boolean,
): readonly Screen[] {
  return screens.flatMap((screen) => {
    const states = screen.states.filter((state) => isPicked(state));

    return states.length === 0 ? [] : [{ ...screen, states }];
  });
}

function toStates(screens: readonly Screen[]): ReadonlyMap<string, ScreenState> {
  return new Map(
    screens.flatMap(({ states }) => states.map((state) => [state.id, state] as const)),
  );
}

function toStorybook({ id }: ScreenState): string {
  return id.slice(0, id.indexOf('/'));
}

export function toBoardChanges(
  baselineScreens: readonly Screen[],
  screens: readonly Screen[],
  { changedIds, checkedIds }: ComparedStates = NO_COMPARISON,
): BoardChanges {
  const states = toStates(screens);
  const baselineStates = toStates(baselineScreens);

  // A Storybook that this version does not hold, or that did not load, says nothing about its states.
  const storybooks = new Set([...states.values()].map((state) => toStorybook(state)));

  const removedScreens = pickScreens(
    baselineScreens,
    (state) => !states.has(state.id) && storybooks.has(toStorybook(state)),
  );

  const changes = new Map<string, StateChange>([
    ...changedIds.flatMap((id) => (states.has(id) ? [[id, 'changed'] as const] : [])),
    ...[...states.keys()].flatMap((id) => (baselineStates.has(id) ? [] : [[id, 'new'] as const])),
    ...[...toStates(removedScreens).keys()].map((id) => [id, 'removed'] as const),
  ]);

  const checked = new Set(checkedIds);

  const waitingIds =
    checkedIds === null
      ? []
      : [...states.keys()].filter((id) => !changes.has(id) && !checked.has(id));

  return {
    baselineStates,
    removedScreens,
    sharedStorybooks: changedIds.filter((id) => storybooks.has(id)),
    states: changes,
    uncheckedIds: new Set(waitingIds),
  };
}

export function findStateMark(changes: BoardChanges | null, id: string): StateMark | undefined {
  return (
    changes?.states.get(id) ?? (changes?.uncheckedIds.has(id) === true ? 'unchecked' : undefined)
  );
}

// The screens with a new, a changed or a removed state, each with those states alone. A removed state stands after the
// others of its screen.
export function pickChangedScreens(
  screens: readonly Screen[],
  { removedScreens, states }: BoardChanges,
): readonly Screen[] {
  const added = pickScreens(screens, ({ id }) => states.has(id));
  const byTitle = Map.groupBy([...added, ...removedScreens], ({ path }) => toTitle(path));

  return [...byTitle.values()].flatMap((parts) => {
    const [first] = parts;

    return first === undefined ? [] : [{ ...first, states: parts.flatMap((part) => part.states) }];
  });
}

// The canvas of a screen has no page of a removed state, so its link leads to the page from before.
export function toListedStateHref(
  changes: BoardChanges | null,
  screen: string,
  { id, name }: Pick<ScreenState, 'id' | 'name'>,
): string {
  return changes?.states.get(id) === 'removed'
    ? toPlaceHref({ flow: null, screen, sideBySide: 'version', state: name })
    : toStateHref(screen, name);
}
