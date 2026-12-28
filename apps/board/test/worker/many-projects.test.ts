import { listDurableObjectIds } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { expect, it } from 'vitest';

import { listProjects } from './project-request.ts';

const BOARD_COUNT = 200;
const PROJECT_COUNT = 12;

// The entries that the publishes and the alarms of the boards leave behind.
await Promise.all(
  Array.from({ length: BOARD_COUNT }, async (_board, index) => {
    const board = `project-${String(index % PROJECT_COUNT)}:branch:${String(index)}`;

    await env.STORIES.put(`boards/${board}`, null);
    await env.STORIES.put(`open-threads/${board}`, null, { customMetadata: { count: '1' } });
  }),
);

it('lists the projects and their comments without waking a board', async () => {
  const projects = await listProjects();
  const counts = projects.map(({ openCommentCount }) => openCommentCount);

  expect(projects).toHaveLength(PROJECT_COUNT);
  expect(counts.reduce((sum, count) => sum + count)).toBe(BOARD_COUNT);
  expect(await listDurableObjectIds(env.BOARDS)).toStrictEqual([]);
});
