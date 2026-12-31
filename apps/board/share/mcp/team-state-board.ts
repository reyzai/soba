import type { ServerClient } from '#share/server-client.ts';
import type { Flow } from '#src/flow.ts';
import type { StateNames } from '#src/state-names.ts';

import { toVersionPath } from '#server/version-path.ts';
import { toBoardAddress } from '#share/board-address.ts';
import { STORYBOOKS, STORYBOOKS_FILE } from '#share/storybooks-file.ts';
import { FLOWS } from '#src/flow.ts';
import { toStateHref } from '#src/place-href.ts';
import { STORY_INDEX } from '#src/story-index.ts';

import type { ListedStates, StateBoard } from './state-board.ts';

import { listStoryStates } from './story-states.ts';

interface TeamStateBoardOptions {
  // The address of the server.
  readonly address: string;
  readonly name: string;
  readonly names: StateNames;
  readonly pages: ServerClient;
  readonly pagesOrigin: string;
  readonly version: string;
}

// The version that a board of the server shows now.
export class TeamStateBoard implements StateBoard {
  public readonly localAddress = null;
  readonly #folder: string;
  readonly #options: TeamStateBoardOptions;

  public constructor(options: TeamStateBoardOptions) {
    this.#folder = toVersionPath(options.name, options.version);
    this.#options = options;
  }

  public get pagesAddress(): string {
    return `${this.#options.pagesOrigin}${this.#folder}`;
  }

  public readonly toLink = (hash: string): string =>
    `${toBoardAddress(this.#options.address, this.#options.name)}${hash}`;

  // The server takes only whole Storybooks, so none is missing.
  public readonly readStates = async (): Promise<ListedStates> => {
    const { names, pages } = this.#options;
    const prefixes = await this.#listPrefixes();

    const states = await Promise.all(
      prefixes.map(async (prefix) =>
        listStoryStates(
          await pages.readJson(`${this.#folder}/${prefix}/index.json`, STORY_INDEX),
          prefix,
          names,
        ),
      ),
    );

    return {
      missingStorybooks: [],
      states: states.flat().map(({ id, name, page }) => ({
        file: null,
        id,
        link: this.toLink(toStateHref(page, name)),
        name,
        page,
      })),
    };
  };

  public readonly listFlows = async (): Promise<readonly Flow[]> => {
    const prefixes = await this.#listPrefixes();

    const flows = await Promise.all(
      prefixes.map(async (prefix) =>
        this.#options.pages.findJson(`${this.#folder}/${prefix}/flows.json`, FLOWS),
      ),
    );

    return flows.flatMap((list) => list ?? []);
  };

  async #listPrefixes(): Promise<readonly string[]> {
    const file = `${this.#folder}/${STORYBOOKS_FILE}`;
    const { prefixes } = await this.#options.pages.readJson(file, STORYBOOKS);

    return prefixes;
  }
}
