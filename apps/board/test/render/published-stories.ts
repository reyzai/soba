import type { HttpHandler, JsonBodyType } from 'msw';

import { http, HttpResponse } from 'msw';

import type { Baseline } from '#server/baseline.ts';
import type { BoardVersion } from '#src/screens.ts';

import { toVersionPath } from '#server/version-path.ts';
import { PAGES_ORIGIN } from '#src/screens.ts';

import { toStateId } from './render-board.tsx';

interface PublishedStories extends BoardVersion {
  // What `flows.json` holds.
  readonly flows?: JsonBodyType;
  // The names of the states of one screen.
  readonly states: readonly string[];
  // The title of the screen in Storybook.
  readonly title: string;
}

// The hostname of the pages answers the board alone.
function answerPages(body: JsonBodyType): Response {
  return HttpResponse.json(body, {
    headers: {
      'access-control-allow-credentials': 'true',
      'access-control-allow-origin': location.origin,
    },
  });
}

// The hostname of the pages, with one Storybook of one screen.
export function answerStories(stories: PublishedStories): readonly HttpHandler[] {
  const { board, flows = [], states, title, version } = stories;
  const address = `${PAGES_ORIGIN}${toVersionPath(board, version)}`;

  const entries = Object.fromEntries(
    states.map((name) => {
      const id = toStateId(name).replace('web/', '');

      return [id, { id, name, tags: [], title }];
    }),
  );

  return [
    // This DOM asks before each request to another origin. A browser asks before none of these.
    http.options(`${address}/*`, () => answerPages(null)),
    http.get(`${address}/storybooks.json`, () => answerPages({ prefixes: ['web'] })),
    http.get(`${address}/web/index.json`, () => answerPages({ entries })),
    http.get(`${address}/web/flows.json`, () => answerPages(flows)),
    http.get(`${address}/web/iframe.html`, () => HttpResponse.html('')),
  ];
}

// Tells which version the board compares this one with.
export function answerBaseline(
  { board, version }: BoardVersion,
  baseline: Baseline | null,
): HttpHandler {
  return http.get(`/api/boards/${encodeURIComponent(board)}/versions/${version}/baseline`, () =>
    HttpResponse.json({ baseline }),
  );
}
