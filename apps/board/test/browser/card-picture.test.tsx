import type { JSX } from 'react';

import { useLayoutEffect } from 'react';
import { expect, it } from 'vitest';
import { render } from 'vitest-browser-react';

import { CardPicture } from '#src/card-picture.tsx';

const IMAGE = new Blob();

interface CardProps {
  readonly isLive: boolean;
  // Runs before the browser paints the change.
  readonly onChange: () => void;
}

function Card({ isLive, onChange }: CardProps): JSX.Element {
  useLayoutEffect(onChange, [isLive, onChange]);

  return (
    <CardPicture
      image={IMAGE}
      isInteractive={false}
      isLive={isLive}
      name="Full"
      onPress={() => undefined}
      onScroll={() => undefined}
      pageId="full"
    />
  );
}

function readVisibility(): string {
  const picture = document.querySelector('[aria-label="Use Full"]');

  return picture === null ? 'missing' : getComputedStyle(picture).visibility;
}

it.for([
  { change: 'comes', shown: ['visible', 'visible'], wasLive: false },
  { change: 'goes', shown: ['hidden', 'visible'], wasLive: true },
])('fills the card in the first paint after its page $change', async ({ shown, wasLive }) => {
  const paints: string[] = [];

  function recordPaint(): void {
    paints.push(readVisibility());
  }

  const { rerender } = await render(<Card isLive={wasLive} onChange={recordPaint} />);

  await rerender(<Card isLive={!wasLive} onChange={recordPaint} />);

  expect(paints).toEqual(shown);
});
