import { renderHook, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';

import type { StoryPage } from '#test/render/story-page.ts';

import { openStoryPage } from '#test/render/story-page.ts';

import { toCard } from './canvas.ts';
import { usePictureRequest } from './use-picture-request.ts';
import { toView } from './view.ts';

const CARD = toCard(
  { hasPresses: false, id: 'search--full', name: 'Full', url: '/web/iframe.html?id=search--full' },
  { name: 'Full', screen: 'Search', view: toView({}, 'light') },
);

function openPage(): StoryPage {
  const frame = document.createElement('iframe');

  document.body.append(frame);

  return openStoryPage(frame);
}

function countRequests({ received }: StoryPage): number {
  return new Set(received.flatMap((message) => (message.type === 'take-picture' ? message.id : [])))
    .size;
}

it('asks again when one turn of the page ends and the next one begins before React draws', async () => {
  const page = openPage();

  const { rerender } = renderHook(
    ({ drawTurn }) => {
      usePictureRequest({
        card: CARD,
        isFullView: false,
        picture: { key: 'v1 1440x1000', pageId: 'full', state: 'none' },
        result: { drawTurn, error: null, frame: page.frame, pressError: null },
        sideBySide: null,
      });
    },
    { initialProps: { drawTurn: 1 } },
  );

  rerender({ drawTurn: 2 });

  await waitFor(() => {
    expect(countRequests(page)).toBe(2);
  });
});
