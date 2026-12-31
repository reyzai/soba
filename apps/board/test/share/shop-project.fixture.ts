import { readFile, rename, rm } from 'node:fs/promises';
import { expect, vi } from 'vitest';
import { z } from 'zod';

import type { Mention } from '#server/mention.ts';

import { toLiveBoard } from '#server/live-board.ts';
import { toProjectBoard } from '#server/project-board.ts';
import { THREAD } from '#server/thread.ts';

import type { AccessEdge } from './access-edge.fixture.ts';
import type { ServerStack } from './server-stack.fixture.ts';

import { PERSON_ID, SERVICE_TOKEN } from './access-edge.fixture.ts';
import { Agent } from './agent.fixture.ts';
import { MacApp } from './mac-app.fixture.ts';
import { startServerStack } from './server-stack.fixture.ts';
import { Workspace } from './share-command.fixture.ts';

const BRANCH = 'feat/cart';
const BUILD = 'shop/storybook-static';
const EARLIER_BUILD = 'earlier/storybook-static';

// No program listens here.
const CLOSED_PORT = 1;

// Not the default project of the server.
export const PROJECT = 'lamp-shop';
export const LIVE_BOARD = toProjectBoard(PROJECT, toLiveBoard(PERSON_ID, BRANCH));
export const START_COMMAND = 'make board';

const CONFIG = {
  commands: { start: START_COMMAND },
  flows: 'shop/flows.json',
  locales: ['en', 'de'],
  project: PROJECT,
  storybooks: [{ app: 'shop', prefix: 'shop' }],
};

const FLOWS = [
  {
    name: 'Buy a lamp',
    steps: [{ action: 'Pay', from: 'shop/shop-cart--with-items', to: 'shop/shop-cart--empty' }],
  },
];

export type Story = readonly [title: string, name: string];

const EARLIER_STORIES: readonly Story[] = [
  ['Shop/Cart', 'Empty'],
  ['Shop/Cart', 'With Items'],
  ['Shop/Cart', 'Sold Out'],
  ['Account/Orders', 'No Orders'],
];

const STORIES: readonly Story[] = [
  ['Shop/Cart', 'Empty'],
  ['Shop/Cart', 'With Items'],
  ['Shop/Cart', 'Loading'],
  ['Account/Orders', 'No Orders'],
];

export const CART_PLACE = {
  screen: 'Shop / Cart',
  state: 'With items',
  view: { locale: 'de', theme: 'dark', viewport: 'phone' },
};

const CART_ANCHOR = {
  element: { offset: { x: 0, y: 0 }, row: null, selector: '#pay', tag: 'button' },
  page: { height: 844, width: 390 },
};

const CREATED_THREAD = z.object({ thread: THREAD });

interface NewThread {
  readonly board?: string;
  readonly mentions?: readonly Mention[];
  readonly place?: Readonly<Record<'screen' | 'state', string>>;
  readonly text?: string;
  readonly token?: string;
}

interface ProjectParts {
  readonly agent: Agent;
  readonly port: number;
  readonly stack: ServerStack;
  readonly workspace: Workspace;
}

function toEntry([title, name]: Story): readonly [string, object] {
  const storyId = `${title}--${name}`.toLowerCase().replaceAll(/[ /]/gu, '-');
  const importPath = `./src/${title.toLowerCase()}.stories.tsx`;

  return [storyId, { id: storyId, importPath, name, tags: [], title, type: 'story' }];
}

export function writeIndex(stories: readonly Story[]): string {
  const entries = Object.fromEntries(stories.map((story) => toEntry(story)));

  return JSON.stringify({ entries });
}

export function toLink(address: string, hash: Readonly<Record<string, string>>): string {
  return `${address}#${new URLSearchParams(hash).toString()}`;
}

/*
 * A project with a board on this computer and one on the real Worker, where a person and an agent work on the
 * cart of a shop.
 */
export class ShopProject {
  public readonly agent: Agent;
  // The address of the board on this computer.
  public readonly boardAddress: string;
  public readonly edge: AccessEdge;
  readonly #stack: ServerStack;
  readonly #workspace: Workspace;

  private constructor({ agent, port, stack, workspace }: ProjectParts) {
    this.agent = agent;
    this.boardAddress = `http://localhost:${port}/`;
    this.edge = stack.edge;
    this.#stack = stack;
    this.#workspace = workspace;
  }

  public static async start(): Promise<ShopProject> {
    const stack = await startServerStack();
    const workspace = await Workspace.create(BRANCH);
    const { address, personToken } = stack.edge;

    await workspace.writeFiles({
      'soba.config.json': JSON.stringify({ ...CONFIG, server: { address } }),
    });

    await workspace.runGit('remote', 'add', 'origin', 'https://example.com/acme/lamps.git');
    await workspace.signIn(address, personToken);
    await workspace.build(EARLIER_BUILD, { 'index.json': writeIndex(EARLIER_STORIES) });

    const port = await workspace.startDevServer();
    const agent = await Agent.start(workspace, port);
    const project = new ShopProject({ agent, port, stack, workspace });

    await project.buildStories(STORIES);
    await workspace.run(['--server', address, `shop=${BUILD}`]);
    await project.publishAsCi('branch:main', EARLIER_BUILD);

    return project;
  }

  // Runs the work with other stories on the board of this computer.
  public async withStories(stories: readonly Story[], work: () => Promise<void>): Promise<void> {
    await this.buildStories(stories);
    await work();
    await this.buildStories(STORIES);
  }

  // Runs the work on another git branch.
  public async withBranch(branch: string, work: () => Promise<void>): Promise<void> {
    await this.#workspace.runGit('switch', '--orphan', branch);
    await work();
    await this.#workspace.runGit('switch', '--orphan', BRANCH);
  }

  // Runs the work with a commit checked out in place of the branch.
  public async withDetachedHead(work: () => Promise<void>): Promise<void> {
    await this.#workspace.leaveBranch();
    await work();
    await this.#workspace.runGit('branch', '--delete', '--force', BRANCH);
    await this.#workspace.runGit('switch', '--orphan', BRANCH);
  }

  // Runs the work before anybody built the Storybook.
  public async withMissingBuild(work: () => Promise<void>): Promise<void> {
    await rm(this.#workspace.toPath(BUILD), { recursive: true });
    await work();
    await this.buildStories(STORIES);
  }

  // Runs the work with another answer of `cloudflared`, or with none.
  public async withToken(token: string | null, work: () => Promise<void>): Promise<void> {
    const { address, personToken } = this.edge;

    await (token === null ? this.#workspace.signOut() : this.#workspace.signIn(address, token));

    await work();
    await this.#workspace.signIn(address, personToken);
  }

  // Runs the work while the Mac app is open, and gives each request the same answer.
  public async withMacApp(
    answer: z.core.util.JSONType,
    work: (app: MacApp) => Promise<void>,
  ): Promise<void> {
    const app = await MacApp.start(this.#workspace.appSocket, answer);

    try {
      await work(app);
    } finally {
      await app.stop();
    }
  }

  // Runs the work with a closed Mac app, which opens a moment after the command of macOS for it. Answers what the app
  // got.
  public async withClosedMacApp(work: () => Promise<void>): Promise<MacApp['requests']> {
    const started = this.#workspace.toPath('tmp/started');

    await this.#workspace.writeProgram('bin/open', `echo "$*" > "${started}"`);

    const [app] = await Promise.all([this.#openMacApp(started), work()]);

    await app.stop();

    return app.requests;
  }

  // Runs the work of an agent on a computer where no board runs.
  public async withClosedBoard(work: (agent: Agent) => Promise<void>): Promise<void> {
    const agent = await Agent.start(this.#workspace, CLOSED_PORT);

    await work(agent);
    await agent.stop();
  }

  // Runs the work of an agent on a computer where nobody started a board yet.
  public async withUnusedComputer(work: (agent: Agent) => Promise<void>): Promise<void> {
    const comments = this.#workspace.toPath('.git/soba');
    const hidden = this.#workspace.toPath('tmp/soba-comments');

    await rename(comments, hidden);
    await this.withClosedBoard(async (agent) => work(agent));
    await rename(hidden, comments);
  }

  public async buildStories(stories: readonly Story[]): Promise<void> {
    await this.#workspace.build(BUILD, {
      'flows.json': JSON.stringify(FLOWS),
      'index.json': writeIndex(stories),
    });
  }

  public async publishAsCi(board: string, build = BUILD): Promise<void> {
    const args = ['--server', this.edge.address, '--board', board, `shop=${build}`];

    await this.#workspace.run(args, SERVICE_TOKEN);
  }

  // Opens a thread as a person does on the page of a board, and answers its ID.
  public async openThread({
    board = LIVE_BOARD,
    mentions,
    place = CART_PLACE,
    text = 'Too low',
    token = this.edge.personToken,
  }: NewThread = {}): Promise<number> {
    const response = await this.edge.sendFromPage(
      `/api/boards/${encodeURIComponent(board)}/threads`,
      {
        body: {
          anchor: JSON.stringify(CART_ANCHOR),
          mentions,
          place: JSON.stringify(place),
          point: { x: 1, y: 1 },
          text,
        },
        headers: { 'cf-access-jwt-assertion': token },
        method: 'POST',
      },
    );

    const { thread } = CREATED_THREAD.parse(await response.json());

    return thread.id;
  }

  // The person visits a board, so the others can mention them.
  public async visitBoard(board: string): Promise<void> {
    const path = `/api/boards/${encodeURIComponent(board)}`;

    const { webSocket } = await this.edge.sendFromPage(`${path}/socket`, {
      headers: { upgrade: 'websocket' },
    });

    webSocket?.accept();

    await vi.waitFor(async () => {
      const response = await this.edge.sendFromPage(`${path}/people`);

      expect(await response.json()).toMatchObject({ people: [{ id: PERSON_ID }] });
    });

    webSocket?.close();
  }

  public async close(): Promise<void> {
    await this.agent.stop();
    await this.#workspace.remove();
    await this.#stack.close();
  }

  async #openMacApp(started: string): Promise<MacApp> {
    await vi.waitFor(async () => {
      expect(await readFile(started, 'utf-8')).toBe('-b ai.reyz.soba\n');
    });

    return MacApp.start(this.#workspace.appSocket, { type: 'opened' });
  }
}
