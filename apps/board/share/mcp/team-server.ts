import type { Config } from '@soba/config';

import { toPagesOrigin } from '@soba/bridge/origins';
import { z } from 'zod';

import type { PublishedBoard } from '#server/published-board.ts';

import { toBranchBoard } from '#server/branch-board.ts';
import { toLiveBoard } from '#server/live-board.ts';
import { toProjectBoard } from '#server/project-board.ts';
import { PUBLISHED_BOARD } from '#server/published-board.ts';
import { toVersionPath } from '#server/version-path.ts';
import { openAccessSession } from '#share/access.ts';
import { BoardClient } from '#share/board-client.ts';
import { findBoardProject } from '#share/board-project.ts';
import { readGitBranch } from '#share/git-branch.ts';
import { ServerClient } from '#share/server-client.ts';
import { STORYBOOKS, STORYBOOKS_FILE } from '#share/storybooks-file.ts';
import { StateNames } from '#src/state-names.ts';
import { STORY_INDEX } from '#src/story-index.ts';

import type { StoryState } from './story-states.ts';

import { listStoryStates } from './story-states.ts';

const BOARDS = z.object({ boards: z.array(PUBLISHED_BOARD) });

export interface TeamBoard {
  readonly address: string;
  readonly client: BoardClient;
  readonly name: string;
  // CI is no person.
  readonly personId: string | undefined;
}

interface TeamServerOptions {
  readonly address: string;
  readonly config: Config;
  readonly project: string | null;
  readonly session: Awaited<ReturnType<typeof openAccessSession>>;
}

// The server of the settings, with the sign-in of the person.
export class TeamServer {
  readonly #address: string;
  readonly #config: Config;
  readonly #headers: Headers;
  readonly #personId: string | undefined;
  // The ID before the names of the boards of the project.
  readonly #project: string | null;

  private constructor({ address, config, project, session }: TeamServerOptions) {
    this.#address = address;
    this.#config = config;
    this.#headers = session.headers;
    this.#personId = session.personId;
    this.#project = project;
  }

  public static async open(config: Config): Promise<TeamServer> {
    const { server } = config;

    if (server === undefined) {
      throw new Error(
        'soba.config.json names no server. Comments and the comparison with an earlier version need one.',
      );
    }

    const { address } = server;
    const session = await openAccessSession(address);
    const project = await findBoardProject({ address, headers: session.headers }, config.project);

    return new TeamServer({ address, config, project, session });
  }

  // The board with this name. Without a name, the one of the git branch, or else the first one.
  public async openBoard(name?: string): Promise<TeamBoard> {
    const board = name ?? (await this.#findBranchBoard());

    return {
      address: this.#address,
      client: new BoardClient({ address: this.#address, board, headers: this.#headers }),
      name: board,
      personId: this.#personId,
    };
  }

  // The states of the board that opens first, which show the default branch.
  public async listFirstBoardStates(): Promise<readonly StoryState[]> {
    const { defaultBranch, properNames } = this.#config;
    const boards = await this.#listBoards();
    const version = boards.find(({ name }) => name === this.#firstBoard)?.version ?? null;

    if (version === null) {
      throw new Error(`The board of ${defaultBranch} shows no version yet.`);
    }

    const pages = new ServerClient({
      address: toPagesOrigin(this.#address),
      headers: this.#headers,
    });

    const folder = toVersionPath(this.#firstBoard, version);
    const { prefixes } = await pages.readJson(`${folder}/${STORYBOOKS_FILE}`, STORYBOOKS);
    const names = new StateNames(properNames);

    const states = await Promise.all(
      prefixes.map(async (prefix) =>
        listStoryStates(
          await pages.readJson(`${folder}/${prefix}/index.json`, STORY_INDEX),
          prefix,
          names,
        ),
      ),
    );

    return states.flat();
  }

  get #firstBoard(): string {
    return toProjectBoard(this.#project, toBranchBoard(this.#config.defaultBranch));
  }

  async #listBoards(): Promise<readonly PublishedBoard[]> {
    const server = new ServerClient({ address: this.#address, headers: this.#headers });
    const { boards } = await server.readJson('/api/boards', BOARDS);

    return boards;
  }

  async #findBranchBoard(): Promise<string> {
    const [boards, branch] = await Promise.all([this.#listBoards(), readGitBranch()]);
    const known = new Set(boards.map(({ name }) => name));
    const branchBoards = branch === '' ? [] : this.#listBranchBoards(branch);
    const name = [...branchBoards, this.#firstBoard].find((candidate) => known.has(candidate));

    if (name === undefined) {
      throw new Error(
        `The server has no board of this branch or of ${this.#config.defaultBranch}. A person shares a branch with: ${this.#config.commands.publish}`,
      );
    }

    return name;
  }

  // The live board of the person first, and then the one of CI.
  #listBranchBoards(branch: string): readonly string[] {
    const liveBoards = this.#personId === undefined ? [] : [toLiveBoard(this.#personId, branch)];

    return [...liveBoards, toBranchBoard(branch)].map((board) =>
      toProjectBoard(this.#project, board),
    );
  }
}
