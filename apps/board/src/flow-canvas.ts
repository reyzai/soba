import type { Canvas } from './canvas.ts';
import type { Flow } from './flow.ts';
import type { Place } from './place.ts';
import type { Screen } from './screens.ts';
import type { View } from './view.ts';

import { toCard } from './canvas.ts';
import { listFlowStates } from './flow.ts';
import { toCanvasName, toTitle } from './place.ts';

interface FlowCanvasOptions {
  readonly place: Place;
  readonly screens: readonly Screen[];
  readonly view: View;
}

// The states of a flow in the order of its steps, each one once. They can come from several screens.
export function toFlowCanvas(flow: Flow, options: FlowCanvasOptions): Canvas {
  const { name, steps } = flow;
  const { place, screens, view } = options;

  const pages = new Map(
    screens.flatMap(({ build, path, states }) =>
      states.map((state) => [state.id, { build, screen: toTitle(path), state }] as const),
    ),
  );

  const ids = [...listFlowStates(flow)];
  const shownPages = ids.flatMap((id) => pages.get(id) ?? []);

  const cards = shownPages.map(({ screen, state }) => ({
    ...toCard(state, { name: toTitle([screen, state.name]), screen, view }),
    label: state.name,
  }));

  const picked = cards.find(
    ({ screen, state }) => screen === place.screen && state === place.state,
  );

  const screen = (picked ?? cards[0])?.screen ?? '';

  return {
    addressFlow: name,
    // Grows with a new build of each Storybook that the flow goes through.
    build: shownPages.reduce((total, { build }) => total + build, 0),
    cards,
    missingStates: ids.filter((id) => !pages.has(id)),
    name: toCanvasName({ flow: name, screen, sideBySide: null, state: null }),
    pickedState: picked?.state ?? null,
    screen,
    sideBySide: null,
    steps,
  };
}
