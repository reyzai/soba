import type { FlowStep } from './flow.ts';
import type { Place } from './place.ts';
import type { Screen, ScreenState } from './screens.ts';
import type { BoardChanges } from './state-changes.ts';
import type { SideBySide, View } from './view.ts';

import { config } from './config.ts';
import { LANGUAGES } from './languages.ts';
import { toCanvasName, toTitle } from './place.ts';
import { toPresetSize } from './screen-size.ts';
import { THEMES } from './themes.ts';

export interface CanvasCard extends ScreenState {
  // The page of the version that the board is compared with.
  readonly isBaseline: boolean;
  // The text over the card. The name of a card in a flow or a selection also has the title of its screen.
  readonly label: string;
  readonly screen: string;
  // Side by side, several cards show the same state.
  readonly state: string;
  readonly view: View;
}

export interface Canvas {
  // The flow in the address. The cards show it, or it holds the state that they show side by side.
  readonly addressFlow: string | null;
  // The IDs of the states in the address, when it picks some. The cards show them, or one of them side by side.
  readonly addressSelection: readonly string[];
  // The number of builds of its Storybooks since the board opened.
  readonly build: number;
  readonly cards: readonly CanvasCard[];
  // Set while the cards show one state side by side.
  readonly sideBySide: SideBySide | null;
  // The IDs of the states that a step names and no Storybook has.
  readonly missingStates: readonly string[];
  readonly name: string;
  // The state in the address, when the canvas has it.
  readonly pickedState: string | null;
  // The title of the screen whose states the cards show. In a flow or a selection, the one of the picked or the first
  // card.
  readonly screen: string;
  // Empty on a canvas that shows no flow.
  readonly steps: readonly FlowStep[];
}

interface CardOptions {
  readonly name: string;
  readonly screen: string;
  readonly view: View;
}

interface CanvasOptions {
  readonly changes: BoardChanges | null;
  readonly view: View;
}

export function findPickedCard({ cards, pickedState, screen }: Canvas): CanvasCard | undefined {
  return cards.find((card) => card.screen === screen && card.state === pickedState);
}

interface ViewItem {
  readonly label: string;
  readonly view: View;
}

// The view in each language, theme or configured size.
function listViews(view: View, part: Exclude<SideBySide, 'version'>): readonly ViewItem[] {
  const { isFullHeight } = view.viewport;

  const items = {
    locale: LANGUAGES.map(({ label, value }) => ({ label, view: { ...view, locale: value } })),
    theme: THEMES.map(({ label, value }) => ({ label, view: { ...view, theme: value } })),
    viewport: config.viewports.map((preset) => ({
      label: preset.label,
      view: { ...view, viewport: toPresetSize(preset, isFullHeight) },
    })),
  };

  return items[part];
}

export function toCard(state: ScreenState, { name, screen, view }: CardOptions): CanvasCard {
  const globals = `&globals=theme:${view.theme};locale:${view.locale}`;

  return {
    ...state,
    isBaseline: false,
    label: name,
    name,
    screen,
    state: state.name,
    url: `${state.url}${globals}`,
    view,
  };
}

// All states of the screen, or the one in the address side by side.
export function toCanvas(
  { build, path, states }: Screen,
  place: Place,
  options: CanvasOptions,
): Canvas {
  const { changes, view } = options;
  const { sideBySide } = place;
  const screen = toTitle(path);

  // A state that is gone has only its page from before.
  const removedStates =
    sideBySide === 'version'
      ? (changes?.removedScreens ?? []).flatMap((removed) =>
          toTitle(removed.path) === screen ? removed.states : [],
        )
      : [];

  const picked = [...states, ...removedStates].find(({ name }) => name === place.state);

  function toVersionCards(state: ScreenState): readonly CanvasCard[] {
    const before = changes?.baselineStates.get(state.id);

    if (before === undefined) {
      return [];
    }

    const card = { ...toCard(before, { name: 'Before', screen, view }), isBaseline: true };

    return changes?.states.get(state.id) === 'removed'
      ? [card]
      : [card, toCard(state, { name: 'Now', screen, view })];
  }

  function toSideCards(state: ScreenState): readonly CanvasCard[] {
    if (sideBySide === null) {
      return [];
    }

    return sideBySide === 'version'
      ? toVersionCards(state)
      : listViews(view, sideBySide).map((item) =>
          toCard(state, { name: item.label, screen, view: item.view }),
        );
  }

  const sideCards = picked === undefined ? [] : toSideCards(picked);
  const isSideBySide = sideCards.length > 0;

  return {
    addressFlow: isSideBySide ? place.flow : null,
    addressSelection: isSideBySide ? (place.selection ?? []) : [],
    build,
    cards: isSideBySide
      ? sideCards
      : states.map((state) => toCard(state, { name: state.name, screen, view })),
    missingStates: [],
    name: isSideBySide ? toCanvasName({ ...place, screen }) : screen,
    pickedState: picked?.name ?? null,
    screen,
    sideBySide: isSideBySide ? sideBySide : null,
    steps: [],
  };
}
