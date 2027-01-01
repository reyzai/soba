import type { JSX } from 'react';

import { useLayoutEffect } from 'react';
import { expect, it } from 'vitest';
import { render } from 'vitest-browser-react';

import { CardPicture } from '#src/card-picture.tsx';

const IMAGE = new Blob();
const CARD = { height: 200, width: 300 };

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

async function drawImage(width: number, height: number): Promise<Blob> {
  const canvas = new OffscreenCanvas(width, height);

  canvas.getContext('2d')?.fillRect(0, 0, width, height);

  return canvas.convertToBlob();
}

it.for([
  { height: 400, name: 'higher' },
  { height: 100, name: 'lower' },
])('keeps the shape of a picture that is $name than its card', async ({ height }) => {
  const image = await drawImage(CARD.width, height);

  await render(
    <div style={{ ...CARD, position: 'relative' }}>
      <CardPicture
        image={image}
        isInteractive={false}
        isLive={false}
        name="Full"
        onPress={() => undefined}
        onScroll={() => undefined}
        pageId="full"
      />
    </div>,
  );

  await expect
    .poll(() => {
      const card = document.querySelector('[aria-label="Use Full"]')?.getBoundingClientRect();
      const picture = document.querySelector('img')?.getBoundingClientRect();

      return {
        height: picture?.height,
        top: (picture?.top ?? 0) - (card?.top ?? 0),
        width: picture?.width,
      };
    })
    .toEqual({ height, top: 0, width: CARD.width });
});
