import type { ScreenSize } from './screen-size.ts';
import type { Screen } from './screens.ts';
import type { SideBySide } from './view.ts';

import { SIDE_BY_SIDE, VIEW } from './view.ts';

const FLOW_KEY = 'flow';
const SIDE_BY_SIDE_KEY = 'side-by-side';
const SCREEN_KEY = 'screen';
const STATE_KEY = 'state';
const SIZE_KEY = 'size';

// The folder of the flows in the names that the board shows.
export const FLOWS_TITLE = 'Flows';

export interface Place {
  // The name of the open flow. Its canvas shows states of several screens.
  readonly flow: string | null;
  // Set while the state stands side by side.
  readonly sideBySide: SideBySide | null;
  readonly screen: string | null;
  readonly state: string | null;
}

type ScreenPlace = Place & Readonly<Record<'screen', string>>;

// The hash of the address names the open screen or flow, and the state that the person picked.
export function readPlace(hash = location.hash): Place {
  const place = new URLSearchParams(hash.slice(1));
  const { data: sideBySide = null } = SIDE_BY_SIDE.safeParse(place.get(SIDE_BY_SIDE_KEY));

  return {
    flow: place.get(FLOW_KEY),
    sideBySide,
    screen: place.get(SCREEN_KEY),
    state: place.get(STATE_KEY),
  };
}

// The place in the address, without the size. A link of the board names no size.
export function readPlaceHash(): string {
  const place = new URLSearchParams(location.hash.slice(1));

  place.delete(SIZE_KEY);

  return place.size === 0 ? '' : `#${place.toString()}`;
}

// Null for an address that names no size.
export function readSize(): ScreenSize | null {
  const text = new URLSearchParams(location.hash.slice(1)).get(SIZE_KEY);

  return VIEW.shape.viewport.safeParse(text).data ?? null;
}

// A copied address opens the same size for each person. The new address takes the place of the open one, so the
// Back button gets no step, and no event tells it.
export function writeSize({ name }: ScreenSize): void {
  const place = new URLSearchParams(location.hash.slice(1));

  if (place.get(SIZE_KEY) !== name) {
    place.set(SIZE_KEY, name);
    history.replaceState(history.state, '', `${location.pathname}${location.search}#${place}`);
  }
}

export function toTitle(path: Screen['path']): string {
  return path.join(' / ');
}

// The names that the picked card can have. In a flow, two screens can have a state of the same name, so a
// card there also has the title of its screen. A link to a flow that is gone opens the screen alone. Side
// by side, each card shows the picked state.
export function listPickedCards(): readonly string[] {
  const { flow, sideBySide, screen, state } = readPlace();

  if (sideBySide !== null || state === null) {
    return [];
  }

  return flow === null ? [state] : [toTitle([screen ?? '', state]), state];
}

export function toScreenHref(title: string): string {
  return `#${new URLSearchParams({ [SCREEN_KEY]: title }).toString()}`;
}

export function toStateHref(title: string, state: string): string {
  return `#${new URLSearchParams({ [SCREEN_KEY]: title, [STATE_KEY]: state }).toString()}`;
}

export function toFlowHref(name: string): string {
  return `#${new URLSearchParams({ [FLOW_KEY]: name }).toString()}`;
}

export function toPlaceHref({ flow, sideBySide, screen, state }: ScreenPlace): string {
  if (state === null) {
    return flow === null ? toScreenHref(screen) : toFlowHref(flow);
  }

  const stateHref = toStateHref(screen, state);
  const href = flow === null ? stateHref : `${toFlowHref(flow)}&${stateHref.slice(1)}`;

  return sideBySide === null ? href : `${href}&${SIDE_BY_SIDE_KEY}=${sideBySide}`;
}

// Two people see the same canvas only when its name is the same. A state side by side has its own.
export function toCanvasName({ flow, sideBySide, screen, state }: ScreenPlace): string {
  if (sideBySide !== null) {
    return toTitle([screen, state ?? '', sideBySide]);
  }

  return flow === null ? screen : toTitle([FLOWS_TITLE, flow]);
}

// A link to the open place changes no hash, so the canvas hears of it through this event.
export function visitPlace(href: string): void {
  if (readPlaceHash() === href) {
    globalThis.dispatchEvent(new HashChangeEvent('hashchange'));

    return;
  }

  location.hash = href;
}
