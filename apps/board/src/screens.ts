import { toPagesOrigin } from '@soba/bridge/origins';
import { z } from 'zod';

import type { Flow } from './flow.ts';

import { FLOWS } from './flow.ts';
import { needsSignIn } from './needs-sign-in.ts';
import { toSentenceCase } from './to-sentence-case.ts';

export const PAGES_ORIGIN = toPagesOrigin(location.origin);

const NOT_FOUND = 404;

const STORY = z.object({
  id: z.string(),
  name: z.string(),
  tags: z.string().array(),
  title: z.string(),
});

const STORY_INDEX = z.object({ entries: z.record(z.string(), STORY) });

export interface ScreenState {
  // The story presses its way to the state, so it needs the focus of the window.
  readonly hasPresses: boolean;
  // The name of the state in the lists of a version: the prefix of its Storybook and the ID of its story.
  readonly id: string;
  readonly name: string;
  readonly url: string;
}

export interface Screen {
  // The number of builds of its Storybook since the board opened.
  readonly build: number;
  // The folders of the screen and its own name, such as Settings, Members, Invites.
  readonly path: readonly string[];
  readonly states: readonly ScreenState[];
}

// `missing` is a Storybook that nobody built or published yet. `failed` is an answer without stories that
// the board can read, and `unreachable` is no answer.
export type StoriesProblem = 'deleted' | 'failed' | 'missing' | 'signed-out' | 'unreachable';

// One version of the stories of a board on the server.
export interface BoardVersion {
  readonly board: string;
  readonly version: string;
}

export interface Stories {
  readonly flows: readonly Flow[];
  // A list of flows is not valid or did not load. The stories can be here without it.
  readonly haveFlowsFailed: boolean;
  // Why a Storybook is not here.
  readonly problem: StoriesProblem | null;
  readonly screens: readonly Screen[];
  // Null for the folders of this computer, and without stories.
  readonly version: BoardVersion | null;
}

interface StorybookBuild {
  readonly build: number;
  // The folder with `index.json` and `flows.json`, and the folder that its pages run in.
  readonly listsUrl: string;
  readonly pagesUrl: string;
  readonly prefix: string;
}

export class StoriesError extends Error {
  public override readonly name = 'StoriesError';
  public readonly problem: StoriesProblem;

  public constructor(problem: StoriesProblem, address: string) {
    super(`${address}: ${problem}`);

    this.problem = problem;
  }
}

export function readProblem({ reason }: Pick<PromiseRejectedResult, 'reason'>): StoriesProblem {
  return reason instanceof StoriesError ? reason.problem : 'failed';
}

function findAnswerProblem(answer: Response): StoriesProblem | null {
  if (needsSignIn(answer)) {
    return 'signed-out';
  }

  if (answer.status === NOT_FOUND) {
    return 'missing';
  }

  return answer.ok ? null : 'failed';
}

async function fetchFile(address: string): Promise<Response> {
  try {
    return await fetch(address, {
      cache: 'no-store',
      credentials: 'include',
      redirect: 'manual',
    });
  } catch {
    throw new StoriesError('unreachable', address);
  }
}

// The title of a story is the place of its screen in the sidebar, as in Storybook.
function toPath(title: string, titles: readonly string[]): readonly string[] {
  const path = title.split('/').map((name) => toSentenceCase(name));

  // Storybook shortens `apps/apps` to `apps`. A screen with the title of a folder goes back into it.
  return titles.some((other) => other.startsWith(`${title}/`))
    ? [...path, ...path.slice(-1)]
    : path;
}

// The hostname of the pages knows the person by a cookie, and a page of another origin sends it on request.
export async function readJson<Schema extends z.ZodType>(
  address: string,
  schema: Schema,
): Promise<z.infer<Schema>> {
  const response = await fetchFile(address);
  const problem = findAnswerProblem(response);

  if (problem !== null) {
    throw new StoriesError(problem, address);
  }

  return schema.parse(await response.json());
}

// The index keeps the order that `storySort` gives.
async function readScreens(storybook: StorybookBuild): Promise<readonly Screen[]> {
  const { build, listsUrl, pagesUrl, prefix } = storybook;
  const { entries } = await readJson(`${listsUrl}/index.json`, STORY_INDEX);
  const stories = Map.groupBy(Object.values(entries), ({ title }) => title);

  return [...stories].map(([title, states]) => ({
    build,
    path: toPath(title, [...stories.keys()]),
    states: states.map(({ id, name, tags }) => ({
      hasPresses: tags.includes('play-fn'),
      id: `${prefix}/${id}`,
      name: toSentenceCase(name),
      url: `${pagesUrl}/iframe.html?viewMode=story&id=${id}`,
    })),
  }));
}

// Most Storybooks publish no flows.
async function readFlows({ listsUrl }: StorybookBuild): Promise<readonly Flow[]> {
  try {
    return await readJson(`${listsUrl}/flows.json`, FLOWS);
  } catch (error) {
    if (readProblem({ reason: error }) === 'missing') {
      return [];
    }

    throw error;
  }
}

// A failure says more than a Storybook that is not there.
function findProblem(readings: readonly PromiseSettledResult<unknown>[]): Stories['problem'] {
  const problems = readings.flatMap((reading) =>
    reading.status === 'rejected' ? [readProblem(reading)] : [],
  );

  return problems.find((problem) => problem !== 'missing') ?? problems[0] ?? null;
}

// A Storybook that is not built hides only its own screens.
export async function readAllStories(
  storybooks: readonly StorybookBuild[],
): Promise<Omit<Stories, 'version'>> {
  const [flowReadings, readings] = await Promise.all([
    Promise.allSettled(storybooks.map(async (storybook) => readFlows(storybook))),
    Promise.allSettled(storybooks.map(async (storybook) => readScreens(storybook))),
  ]);

  return {
    flows: flowReadings.flatMap((reading) => (reading.status === 'fulfilled' ? reading.value : [])),
    haveFlowsFailed: flowReadings.some(({ status }) => status === 'rejected'),
    problem: findProblem(readings),
    screens: readings.flatMap((reading) => (reading.status === 'fulfilled' ? reading.value : [])),
  };
}
