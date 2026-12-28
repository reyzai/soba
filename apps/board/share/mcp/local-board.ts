import type { z } from 'zod';

import path from 'node:path';

import type { ConfigFile } from '#share/config-file.ts';
import type { StorybookApp } from '#share/storybook-builds.ts';
import type { Flow } from '#src/flow.ts';

import { BoardClient } from '#share/board-client.ts';
import { listStorybooks } from '#share/configured-storybooks.ts';
import { SETTINGS_FOLDER, SETTINGS_FOLDER_PATH } from '#share/settings-folder.ts';
import { FLOWS } from '#src/flow.ts';
import { LOCAL_BOARD, LOCAL_PERSON_ID } from '#src/local-board.ts';
import { toStateHref } from '#src/place-href.ts';
import { StateNames } from '#src/state-names.ts';
import { STORY_INDEX } from '#src/story-index.ts';

import type { CommentBoard } from './comment-board.ts';

import { listStoryStates } from './story-states.ts';

const NOT_FOUND = 404;
const LONGEST_SEARCH_MS = 2000;

export interface LocalState {
  // The story file, from the folder of the settings.
  readonly file: string | null;
  readonly id: string;
  readonly link: string;
  readonly name: string;
  readonly page: string;
}

export interface LocalStates {
  // The prefix of each Storybook that has no build, or one that nobody can read.
  readonly missingStorybooks: readonly string[];
  readonly states: readonly LocalState[];
}

interface RunningBoard {
  readonly address: string;
  // The folder of its settings.
  readonly folder: string;
}

// Answers nothing when no program holds the port, or one that is no board.
async function findRunningBoard(port: number): Promise<RunningBoard | null> {
  const address = `http://localhost:${port}`;

  try {
    const response = await fetch(`${address}${SETTINGS_FOLDER_PATH}`, {
      signal: AbortSignal.timeout(LONGEST_SEARCH_MS),
    });

    return response.ok
      ? { address, folder: SETTINGS_FOLDER.parse(await response.json()).folder }
      : null;
  } catch {
    return null;
  }
}

// The board that `start` of the settings runs on this computer.
export class LocalBoard {
  public readonly address: string;
  readonly #configFile: ConfigFile;

  private constructor(address: string, configFile: ConfigFile) {
    this.address = address;
    this.#configFile = configFile;
  }

  // The board of these settings at one of the ports. Another worktree can run its own.
  public static async open(ports: readonly number[], configFile: ConfigFile): Promise<LocalBoard> {
    const { config, folder } = configFile;
    const answers = await Promise.all(ports.map(async (port) => findRunningBoard(port)));
    const boards = answers.filter((board) => board !== null);
    const own = boards.find((board) => board.folder === folder);

    if (own === undefined) {
      throw new Error(
        [
          `No board of ${folder} runs at port ${ports.join(', ')}.`,
          ...boards.map((board) => `The board at ${board.address} belongs to ${board.folder}.`),
          `Start the board, and leave it open: ${config.commands.start}`,
          'When it runs at another port, start the agent with SOBA_PORT=<port>.',
        ].join('\n'),
      );
    }

    return new LocalBoard(own.address, configFile);
  }

  public toCommentBoard(): CommentBoard {
    return {
      address: `${this.address}/`,
      client: new BoardClient({
        address: this.address,
        board: LOCAL_BOARD,
        headers: new Headers(),
      }),
      name: LOCAL_BOARD,
      personId: LOCAL_PERSON_ID,
    };
  }

  // A Storybook that is not built hides only its own states.
  public async readStates(): Promise<LocalStates> {
    const readings = await Promise.all(
      listStorybooks(this.#configFile).map(async (storybook) => ({
        prefix: storybook.prefix,
        states: await this.#findStorybookStates(storybook),
      })),
    );

    return {
      missingStorybooks: readings.flatMap(({ prefix, states }) =>
        states === null ? [prefix] : [],
      ),
      states: readings.flatMap(({ states }) => states ?? []),
    };
  }

  public async findState(id: string): Promise<LocalState> {
    const { missingStorybooks, states } = await this.readStates();
    const state = states.find((candidate) => candidate.id === id);

    if (state === undefined) {
      const missing = missingStorybooks.join(', ');

      throw new Error(
        missing === ''
          ? 'The board has no state with this ID. Find the ID with search_board.'
          : `The board has no state with this ID. These Storybooks are not built: ${missing}`,
      );
    }

    return state;
  }

  // Most Storybooks have no flows.
  public async listFlows(): Promise<readonly Flow[]> {
    const flows = await Promise.all(
      listStorybooks(this.#configFile).map(async ({ prefix }) =>
        this.#findFile(`${prefix}/flows.json`, FLOWS),
      ),
    );

    return flows.flatMap((list) => list ?? []);
  }

  async #findStorybookStates(storybook: StorybookApp): Promise<readonly LocalState[] | null> {
    const names = new StateNames(this.#configFile.config.properNames);
    const index = await this.#findIndex(storybook);

    if (index === null) {
      return null;
    }

    return listStoryStates(index, storybook.prefix, names).map(
      ({ id, importPath, name, page }) => ({
        file: importPath === undefined ? null : this.#toProjectPath(storybook, importPath),
        id,
        link: `${this.address}/${toStateHref(page, name)}`,
        name,
        page,
      }),
    );
  }

  // A build that failed can leave a file that nobody can read.
  async #findIndex({ prefix }: StorybookApp): Promise<z.infer<typeof STORY_INDEX> | null> {
    try {
      return await this.#findFile(`${prefix}/index.json`, STORY_INDEX);
    } catch {
      return null;
    }
  }

  // Storybook writes the path from the folder of the app.
  #toProjectPath({ app }: StorybookApp, importPath: string): string {
    return path.relative(this.#configFile.folder, path.resolve(app, importPath));
  }

  // Answers nothing for a file that is not there.
  async #findFile<Schema extends z.ZodType>(
    file: string,
    schema: Schema,
  ): Promise<z.infer<Schema> | null> {
    const response = await fetch(`${this.address}/${file}`);

    if (response.status === NOT_FOUND) {
      return null;
    }

    try {
      return schema.parse(await response.json());
    } catch {
      throw new Error(`The board cannot read ${file}. Correct the file, and build its Storybook.`);
    }
  }
}
