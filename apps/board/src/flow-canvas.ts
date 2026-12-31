import type { Canvas } from './canvas.ts';
import type { Flow } from './flow.ts';
import type { Place } from './place.ts';
import type { Screen } from './screens.ts';
import type { View } from './view.ts';

import { toCard } from './canvas.ts';
import { listFlowStates } from './flow.ts';
import { FLOWS_TITLE, SELECTION_TITLE, toTitle } from './place.ts';

interface MixedCanvasOptions {
  readonly place: Place;
  readonly screens: readonly Screen[];
  readonly view: View;
}

interface MixedCanvas {
  readonly ids: readonly string[];
  readonly name: string;
}

// States of several screens. The name of each card has the title of its screen.
function toMixedCanvas({ ids, name }: MixedCanvas, options: MixedCanvasOptions): Canvas {
  const { place, screens, view } = options;

  const pages = new Map(
    screens.flatMap(({ build, path, states }) =>
      states.map((state) => [state.id, { build, screen: toTitle(path), state }] as const),
    ),
  );

  const shownPages = ids.flatMap((id) => pages.get(id) ?? []);

  const cards = shownPages.map(({ screen, state }) => ({
    ...toCard(state, { name: toTitle([screen, state.name]), screen, view }),
    label: state.name,
  }));

  const picked = cards.find(
    ({ screen, state }) => screen === place.screen && state === place.state,
  );

  return {
    addressFlow: null,
    addressSelection: [],
    // Grows with a new build of each Storybook that the states come from.
    build: shownPages.reduce((total, { build }) => total + build, 0),
    cards,
    missingStates: ids.filter((id) => !pages.has(id)),
    name,
    pickedState: picked?.state ?? null,
    screen: (picked ?? cards[0])?.screen ?? '',
    sideBySide: null,
    steps: [],
  };
}

// The states of a flow in the order of its steps, each one once.
export function toFlowCanvas(flow: Flow, options: MixedCanvasOptions): Canvas {
  const { name, steps } = flow;

  const canvas = toMixedCanvas(
    { ids: [...listFlowStates(flow)], name: toTitle([FLOWS_TITLE, name]) },
    options,
  );

  return { ...canvas, addressFlow: name, steps };
}

// The states that the address picks, in its order. A state that is gone has no card.
export function toSelectionCanvas(
  selection: readonly string[],
  options: MixedCanvasOptions,
): Canvas {
  const canvas = toMixedCanvas(
    { ids: selection, name: toTitle([SELECTION_TITLE, ...selection]) },
    options,
  );

  return { ...canvas, addressSelection: selection, missingStates: [] };
}
