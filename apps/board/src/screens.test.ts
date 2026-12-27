// @vitest-environment happy-dom
import type { JsonBodyType } from 'msw';

import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, expect, it } from 'vitest';

import { findPageIcon } from './find-page-icon.ts';
import { readFolderStories } from './folder-stories.ts';
import { toTitle } from './place.ts';
import { readVersionStories } from './version-stories.ts';

// Most Storybooks publish no flows.
const network = setupServer(
  http.get('*/flows.json', () => HttpResponse.json(null, { status: 404 })),
);

network.listen({ onUnhandledFrame: 'error' });

afterEach(() => {
  network.resetHandlers();
});

afterAll(() => {
  network.close();
});

const VERSION = `http://pages.${location.host}/boards/branch%3Amain/versions/one`;

const INDEX = {
  entries: {
    'settings-overview--empty': {
      id: 'settings-overview--empty',
      name: 'Empty',
      tags: [],
      title: 'Settings/Overview',
    },
  },
};

const PAGE = 'iframe.html?viewMode=story&id=settings-overview--empty';

function answerPages(body: JsonBodyType): Response {
  return HttpResponse.json(body, {
    headers: {
      'access-control-allow-credentials': 'true',
      'access-control-allow-origin': location.origin,
    },
  });
}

it('reads the pages of a version from its own address', async () => {
  network.use(
    // This DOM asks before each request to another origin. A browser asks before none of these.
    http.options(`${VERSION}/*`, () => answerPages(null)),
    http.get(`${VERSION}/storybooks.json`, () => answerPages({ prefixes: ['web'] })),
    http.get(`${VERSION}/web/index.json`, () => answerPages(INDEX)),
    http.get(`${VERSION}/web/flows.json`, () => answerPages([])),
  );

  const { screens } = await readVersionStories({ board: 'branch:main', build: 1, version: 'one' });

  expect(screens).toStrictEqual([
    {
      build: 1,
      path: ['Settings', 'Overview'],
      states: [
        {
          hasPresses: false,
          id: 'web/settings-overview--empty',
          name: 'Empty',
          url: `${VERSION}/web/${PAGE}`,
        },
      ],
    },
  ]);
});

it('shows the pages of the other Storybooks when one is not built', async () => {
  network.use(
    http.get(`${location.origin}/app/index.json`, () => HttpResponse.json(INDEX)),
    http.get(`${location.origin}/admin/index.json`, () => HttpResponse.json(null, { status: 404 })),
  );

  const { problem, screens } = await readFolderStories(new Map());

  expect(screens.map(({ path }) => path)).toStrictEqual([['Settings', 'Overview']]);
  expect(problem).toBe('missing');
});

it('shows the pages of a Storybook without flows', async () => {
  network.use(http.get('*/index.json', () => HttpResponse.json(INDEX)));

  const { flows, haveFlowsFailed, problem, screens } = await readFolderStories(new Map());

  expect(flows).toStrictEqual([]);
  expect(haveFlowsFailed).toBe(false);
  expect(problem).toBeNull();
  expect(screens).not.toHaveLength(0);
});

it('keeps the pages and the other flows when a list of flows is not valid', async () => {
  const flow = { name: 'Setup', steps: [{ action: 'Go', from: 'app/one', to: 'app/two' }] };

  network.use(
    http.get('*/index.json', () => HttpResponse.json(INDEX)),
    http.get(`${location.origin}/app/flows.json`, () => HttpResponse.json([flow])),
    http.get(`${location.origin}/admin/flows.json`, () => HttpResponse.json([{ name: 'Setup' }])),
  );

  const { flows, haveFlowsFailed, problem, screens } = await readFolderStories(new Map());

  expect(flows).toStrictEqual([flow]);
  expect(haveFlowsFailed).toBe(true);
  expect(problem).toBeNull();
  expect(screens).not.toHaveLength(0);
});

it('tells a failure from a Storybook that is not built', async () => {
  network.use(
    http.get(`${location.origin}/app/index.json`, () => HttpResponse.json(null, { status: 500 })),
    http.get(`${location.origin}/admin/index.json`, () => HttpResponse.json(null, { status: 404 })),
  );

  expect(await readFolderStories(new Map())).toStrictEqual({
    flows: [],
    haveFlowsFailed: false,
    problem: 'failed',
    screens: [],
    version: null,
  });
});

it('shows the icon of a page that has the title of a folder', async () => {
  const page = { name: 'Full', tags: [], title: 'Shop/orders' };
  const subpage = { ...page, title: 'Shop/orders/refunds' };

  network.use(
    http.get('*/index.json', () =>
      HttpResponse.json({
        entries: { page: { ...page, id: 'page' }, subpage: { ...subpage, id: 'subpage' } },
      }),
    ),
  );

  const { screens } = await readFolderStories(new Map());
  const symbols = screens.map(({ path }) => findPageIcon(toTitle(path)));

  expect(new Set(symbols)).toStrictEqual(new Set(['banknote', 'cart']));
});
