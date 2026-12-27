import type { z } from 'zod';

import path from 'node:path';

import type { ConfigFile } from '#share/config-file.ts';
import type { Storybook } from '#share/storybook.ts';
import type { Flow } from '#src/flow.ts';

import { listStorybooks } from '#share/configured-storybooks.ts';
import { FLOWS } from '#src/flow.ts';
import { toStateHref } from '#src/place-href.ts';
import { StateNames } from '#src/state-names.ts';

import { listStoryStates, STORY_INDEX } from './story-states.ts';

const NOT_FOUND = 404;

export interface LocalState {
  // The story file, from the folder of the settings.
  readonly file: string | null;
  readonly id: string;
  readonly link: string;
  readonly name: string;
  readonly page: string;
}

// The board that `start` of the settings runs on this computer.
export class LocalBoard {
  public readonly address: string;
  readonly #configFile: ConfigFile;

  public constructor(address: string, configFile: ConfigFile) {
    this.address = address;
    this.#configFile = configFile;
  }

  public async listStates(): Promise<readonly LocalState[]> {
    const names = new StateNames(this.#configFile.config.properNames);

    const states = await Promise.all(
      listStorybooks(this.#configFile).map(async (storybook) => {
        const index = await this.#readFile(`${storybook.prefix}/index.json`, STORY_INDEX);

        if (index === null) {
          throw new Error(
            `The board at ${this.address} has no Storybook "${storybook.prefix}". Another project can run there, or its build failed. ${this.#startHint}`,
          );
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
      }),
    );

    return states.flat();
  }

  public async findState(id: string): Promise<LocalState> {
    const states = await this.listStates();
    const state = states.find((candidate) => candidate.id === id);

    if (state === undefined) {
      throw new Error(`The board has no state with this ID. Find the ID with search_board.`);
    }

    return state;
  }

  // Most Storybooks have no flows.
  public async listFlows(): Promise<readonly Flow[]> {
    const flows = await Promise.all(
      listStorybooks(this.#configFile).map(async ({ prefix }) =>
        this.#readFile(`${prefix}/flows.json`, FLOWS),
      ),
    );

    return flows.flatMap((list) => list ?? []);
  }

  get #startHint(): string {
    return `Start the board, and leave it open: ${this.#configFile.config.commands.start}`;
  }

  // Storybook writes the path from the folder of the app, which holds the folder of the build.
  #toProjectPath({ folder }: Storybook, importPath: string): string {
    const file = path.resolve(path.dirname(folder), importPath);

    return path.relative(this.#configFile.folder, file);
  }

  // Answers nothing for a file that is not there.
  async #readFile<Schema extends z.ZodType>(
    file: string,
    schema: Schema,
  ): Promise<z.infer<Schema> | null> {
    const response = await this.#fetchFile(file);

    if (response.status === NOT_FOUND) {
      return null;
    }

    return schema.parse(await response.json());
  }

  async #fetchFile(file: string): Promise<Response> {
    try {
      return await fetch(`${this.address}/${file}`);
    } catch {
      throw new Error(`No board runs at ${this.address}. ${this.#startHint}`);
    }
  }
}
