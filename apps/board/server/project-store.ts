import type { ClientConfig } from '@soba/config';

import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';

import type {
  ProjectAvailability,
  ProjectClaim,
  ProjectList,
  ProjectPublication,
  ProjectRecord,
  ProjectSettings,
} from '#server/project.ts';
import type { PublishedBoard } from '#server/published-board.ts';

import { listBoards } from '#server/board-list.ts';
import { BRANCH_PREFIX, toBranchBoard } from '#server/branch-board.ts';
import { findServerName, readConfig } from '#server/deployed-config.ts';
import { listObjects } from '#server/list-objects.ts';
import { LIVE_PREFIX } from '#server/live-board.ts';
import { readOpenThreadCounts } from '#server/open-thread-count.ts';
import { findProjectId, toProjectBoard } from '#server/project-board.ts';
import { deleteProjectPeople } from '#server/project-people.ts';
import {
  MAX_REPOSITORIES,
  PROJECT_RECORD,
  toProjectName,
  toProjectSettings,
} from '#server/project.ts';
import { putSharedObject } from '#server/put-shared-object.ts';
import { readUnreadMentionCounts } from '#server/unread-mention-counts.ts';

const PREFIX = 'projects/';
const BOARD_PREFIX = 'boards/';
const END_PREFIX = 'ended-boards/';
const DEFAULT_PROJECT = 'default-project';

// Two publishes at the same time read one record. The second one reads it again.
const MAX_TRIES = 5;

const DEFAULT_METADATA = z.object({ id: z.string() });

const ENCODED_TEXT = z.string().transform(decodeURIComponent);

// What the list shows of a record. R2 gives it without a request for each object.
const METADATA = z.object({
  // Empty for none.
  branch: ENCODED_TEXT,
  // Empty for none.
  command: ENCODED_TEXT,
  name: ENCODED_TEXT,
  // Empty for none.
  symbol: z.string(),
});

interface ShownRecord extends Pick<ProjectRecord, 'defaultBranch' | 'name' | 'symbol'> {
  readonly publishCommand: string;
}

// The settings that no version may bring by itself.
type PageSettings = Pick<ClientConfig, 'appDownloadUrl' | 'commands' | 'defaultBranch' | 'name'>;

export type ProjectError =
  | 'NO_DEFAULT_PROJECT'
  | 'OTHER_REPOSITORY'
  | 'PROJECT_HAS_BOARDS'
  | 'PROJECT_REQUIRED'
  | 'REPOSITORY_REQUIRED'
  | 'TOO_MANY_REPOSITORIES'
  | 'UNKNOWN_PROJECT'
  | 'WRONG_PROJECT';

export type LinkOutcome = ProjectError | 'linked' | 'linked-already';

interface CountedProjects extends ProjectList {
  // The boards from before the counts.
  readonly uncountedBoards: readonly PublishedBoard[];
}

type ProjectChange = { readonly error: ProjectError } | { readonly record: ProjectRecord };

interface StoredRecord {
  readonly etag: string;
  readonly record: ProjectRecord;
}

function toMetadata(record: ProjectRecord): z.input<typeof METADATA> {
  const { commands, defaultBranch, name, symbol } = record;

  return {
    branch: encodeURIComponent(defaultBranch ?? ''),
    command: encodeURIComponent(commands?.publish ?? ''),
    name: encodeURIComponent(name),
    symbol: symbol ?? '',
  };
}

function hasRepository({ repositories }: ProjectRecord, others: readonly string[]): boolean {
  return !new Set(repositories).isDisjointFrom(new Set(others));
}

// The key of the default project ends with the slash, because its boards have no ID in their names.
function toEndKey(boardProjectId: string | null): string {
  return `${END_PREFIX}${boardProjectId ?? ''}`;
}

// An empty R2 object per project. Its upload time is the end of the last board that ended.
export async function saveBoardEnd(stories: R2Bucket, boardName: string): Promise<void> {
  await putSharedObject(stories, toEndKey(findProjectId(boardName)));
}

/*
 * The projects of the server, as R2 objects. The boards from before the projects keep their names and their
 * storage, and belong to the default project.
 */
export class ProjectStore {
  readonly #env: Env;
  readonly #stories: R2Bucket;

  public constructor(env: Env) {
    this.#env = env;
    this.#stories = env.STORIES;
  }

  // The first publish of any project fixes it, so a later change of the settings moves no board.
  public async readDefaultId(): Promise<string | null> {
    const fixed = await this.#stories.head(DEFAULT_PROJECT);

    if (fixed !== null) {
      return DEFAULT_METADATA.parse(fixed.customMetadata).id;
    }

    const { project = null } = await readConfig(this.#env);

    return project;
  }

  // The board that the others of its project are compared with.
  public async findBaselineBoard(boardName: string): Promise<string> {
    const id = findProjectId(boardName);

    if (id === null) {
      return this.#env.BASELINE_BOARD;
    }

    const [stored, config] = await Promise.all([this.#read(id), readConfig(this.#env)]);

    return this.#toFirstBoard(id, stored?.record.defaultBranch ?? config.defaultBranch);
  }

  // The first board of the default project for an ID that has no project.
  public async findFirstBoard(id: string): Promise<string> {
    const [defaultId, stored, config] = await Promise.all([
      this.readDefaultId(),
      this.#read(id),
      readConfig(this.#env),
    ]);

    return stored === null || id === defaultId
      ? this.#env.BASELINE_BOARD
      : this.#toFirstBoard(id, stored.record.defaultBranch ?? config.defaultBranch);
  }

  // A person can publish any settings to a live board. So the commands to run, and what names the project, come
  // from its record, or from the server. The address of the Mac app comes from the server alone.
  public async readSettings(boardName: string): Promise<PageSettings> {
    const boardProjectId = findProjectId(boardName);

    const [{ appDownloadUrl, commands, defaultBranch, name }, id] = await Promise.all([
      readConfig(this.#env),
      boardProjectId ?? this.readDefaultId(),
    ]);

    const stored = id === null ? null : await this.#read(id);
    const record = stored?.record;

    return {
      appDownloadUrl,
      commands: { ...commands, ...record?.commands },
      defaultBranch: (boardProjectId === null ? null : record?.defaultBranch) ?? defaultBranch,
      name: record?.name ?? toProjectName(name),
    };
  }

  // The unread mentions are the ones of the person who asks.
  public async list(personId: string | null): Promise<CountedProjects> {
    const [defaultId, config, records, boards, openThreadCounts, mentionCounts, ends] =
      await Promise.all([
        this.readDefaultId(),
        readConfig(this.#env),
        this.#listRecords(),
        listBoards(this.#stories),
        readOpenThreadCounts(this.#stories),
        personId === null ? new Map() : readUnreadMentionCounts(this.#stories, personId),
        this.#listEnds(),
      ]);

    const boardsOfProjects = Map.groupBy(boards, ({ name }) => findProjectId(name));

    // An old server has no record of its default project.
    const defaultRecord: ShownRecord = {
      defaultBranch: config.defaultBranch,
      name: toProjectName(config.name),
      publishCommand: config.commands.publish,
      symbol: config.symbol ?? null,
    };

    // The ID in the names of its boards.
    const ids = new Set([
      ...boardsOfProjects.keys(),
      ...[...records.keys()].map((id) => (id === defaultId ? null : id)),
    ]);

    const projects = [...ids].flatMap((boardProjectId) => {
      const isDefault = boardProjectId === null;
      const id = boardProjectId ?? defaultId;
      const ownBoards = boardsOfProjects.get(boardProjectId) ?? [];
      const endedAt = ends.get(toEndKey(boardProjectId)) ?? null;

      // Its first publish did not end well.
      if (ownBoards.length === 0 && endedAt === null) {
        return [];
      }

      const record = records.get(id ?? '') ?? {
        ...defaultRecord,
        ...(!isDefault && { name: boardProjectId, symbol: null }),
      };

      const { defaultBranch, name, publishCommand, symbol } = record;
      const mentionCount = this.#addCounts(ownBoards, mentionCounts);

      return [
        {
          endedAt,
          firstBoard: this.#toFirstBoard(boardProjectId, defaultBranch ?? config.defaultBranch),
          id,
          isDefault,
          ...(mentionCount > 0 && { mentionCount }),
          name,
          openCommentCount: this.#addCounts(ownBoards, openThreadCounts),
          publishCommand: publishCommand || config.commands.publish,
          publishedAt:
            ownBoards
              .map(({ publishedAt }) => publishedAt)
              .toSorted()
              .at(-1) ?? null,
          symbol,
        },
      ];
    });

    return {
      projects,
      serverName: findServerName(config, this.#env),
      uncountedBoards: boards.filter(({ name }) => !openThreadCounts.has(name)),
    };
  }

  // Answers why nobody can make a project with the ID, or null. A project whose first publish failed has its ID
  // too, and no list shows it.
  public async findNewProjectRefusal(id: string): Promise<ProjectAvailability['refusal']> {
    const [defaultId, record] = await Promise.all([
      this.readDefaultId(),
      this.#stories.head(`${PREFIX}${id}`),
    ]);

    if (defaultId === null) {
      return 'NO_DEFAULT_PROJECT';
    }

    return id === defaultId || record !== null ? 'PROJECT_EXISTS' : null;
  }

  // Answers why an upload may not go to the board, or null.
  public async findRefusal(boardName: string, claim: ProjectClaim): Promise<ProjectError | null> {
    const boardProjectId = findProjectId(boardName);
    const { project, repositories } = claim;

    if (project === undefined && boardProjectId !== null) {
      return 'PROJECT_REQUIRED';
    }

    const defaultId = await this.readDefaultId();

    if (project !== undefined) {
      if (defaultId === null) {
        return 'NO_DEFAULT_PROJECT';
      }

      if (boardProjectId !== (project.id === defaultId ? null : project.id)) {
        return 'WRONG_PROJECT';
      }

      if (repositories.length === 0) {
        return 'REPOSITORY_REQUIRED';
      }
    }

    const id = project?.id ?? defaultId;

    // A client from before the projects names no repository. It publishes as it did.
    if (id === null || repositories.length === 0) {
      return null;
    }

    const stored = await this.#read(id);

    return stored === null || hasRepository(stored.record, repositories)
      ? null
      : 'OTHER_REPOSITORY';
  }

  /*
   * Answers why CI may not delete the board, or null. A client that names no project means the default one,
   * which is only sure while the server has no other.
   */
  public async findDeletionRefusal(
    boardName: string,
    claim: ProjectClaim,
  ): Promise<ProjectError | null> {
    return claim.project === undefined && (await this.#hasOtherProjects())
      ? 'PROJECT_REQUIRED'
      : this.findRefusal(boardName, claim);
  }

  /*
   * Makes the project, or takes its new name. R2 stores a first record only while there is none, so one of
   * two repositories gets a new ID.
   */
  public async claim(boardName: string, claim: ProjectClaim): Promise<ProjectError | null> {
    const refusal = await this.findRefusal(boardName, claim);
    const { project, repositories } = claim;

    if (refusal !== null || project === undefined) {
      return refusal;
    }

    await this.#saveDefaultProject();

    return this.#change(project.id, async (record) => {
      if (record === null) {
        const settings = await this.#toFirstSettings(boardName, project);

        return { record: { ...settings, repositories: repositories.slice(0, 1) } };
      }

      if (!hasRepository(record, repositories)) {
        return { error: 'OTHER_REPOSITORY' };
      }

      const defaultBranch = record.defaultBranch ?? project.defaultBranch;

      return boardName === this.#toFirstBoard(findProjectId(boardName), defaultBranch)
        ? { record: { ...toProjectSettings(project), repositories: record.repositories } }
        : { record };
    });
  }

  public async link(id: string, repository: string): Promise<LinkOutcome> {
    const outcome = { isLinkedAlready: false };

    const error = await this.#change(id, (record) => {
      if (record === null) {
        return { error: 'UNKNOWN_PROJECT' };
      }

      outcome.isLinkedAlready = hasRepository(record, [repository]);

      if (outcome.isLinkedAlready) {
        return { record };
      }

      return record.repositories.length < MAX_REPOSITORIES
        ? { record: { ...record, repositories: [...record.repositories, repository] } }
        : { error: 'TOO_MANY_REPOSITORIES' };
    });

    return error ?? (outcome.isLinkedAlready ? 'linked-already' : 'linked');
  }

  /*
   * A publish claims the project again after its board stands in the list. So a board that appears during the
   * removal is either found by the second look here, or makes its project anew.
   */
  public async remove(id: string): Promise<ProjectError | null> {
    const boardProjectId = id === (await this.readDefaultId()) ? null : id;

    if (await this.#hasBoards(boardProjectId)) {
      return 'PROJECT_HAS_BOARDS';
    }

    const stored = await this.#read(id);

    await this.#stories.delete(`${PREFIX}${id}`);

    if (await this.#hasBoards(boardProjectId)) {
      if (stored !== null) {
        await this.#create(id, stored.record);
      }

      return 'PROJECT_HAS_BOARDS';
    }

    await Promise.all([
      this.#stories.delete(toEndKey(boardProjectId)),
      deleteProjectPeople(this.#stories, boardProjectId),
    ]);

    return null;
  }

  #addCounts(boards: readonly PublishedBoard[], counts: ReadonlyMap<string, number>): number {
    return boards.reduce((sum, { name }) => sum + (counts.get(name) ?? 0), 0);
  }

  // The board of the default branch, which alone changes the project. The server itself names the one of its
  // default project.
  #toFirstBoard(boardProjectId: string | null, defaultBranch: string): string {
    return boardProjectId === null
      ? this.#env.BASELINE_BOARD
      : toProjectBoard(boardProjectId, toBranchBoard(defaultBranch));
  }

  // The first publish names a new project. From another board than the one of the default branch it brings no
  // command and no default branch, and it says nothing about the default project, which the server knows.
  async #toFirstSettings(boardName: string, project: ProjectPublication): Promise<ProjectSettings> {
    const boardProjectId = findProjectId(boardName);

    if (boardName === this.#toFirstBoard(boardProjectId, project.defaultBranch)) {
      return toProjectSettings(project);
    }

    const publication =
      boardProjectId === null ? { ...(await readConfig(this.#env)), id: project.id } : project;

    return { ...toProjectSettings(publication), commands: null, defaultBranch: null };
  }

  async #hasBoards(boardProjectId: string | null): Promise<boolean> {
    const pages = await Promise.all(
      [BRANCH_PREFIX, LIVE_PREFIX].map(async (prefix) =>
        this.#stories.list({
          limit: 1,
          prefix: `${BOARD_PREFIX}${toProjectBoard(boardProjectId, prefix)}`,
        }),
      ),
    );

    return pages.some(({ objects }) => objects.length > 0);
  }

  async #hasOtherProjects(): Promise<boolean> {
    const [defaultId, { objects }] = await Promise.all([
      this.readDefaultId(),
      this.#stories.list({ limit: 2, prefix: PREFIX }),
    ]);

    return objects.some(({ key }) => key !== `${PREFIX}${defaultId ?? ''}`);
  }

  // Every publish comes here, and R2 takes one write of a key in a second.
  async #saveDefaultProject(): Promise<void> {
    if ((await this.#stories.head(DEFAULT_PROJECT)) !== null) {
      return;
    }

    const { project } = await readConfig(this.#env);

    if (project !== undefined) {
      await this.#stories.put(DEFAULT_PROJECT, null, {
        customMetadata: { id: project },
        onlyIf: new Headers({ 'if-none-match': '*' }),
      });
    }
  }

  // Writes only over the record that the change was made from.
  async #change(
    id: string,
    change: (record: ProjectRecord | null) => ProjectChange | Promise<ProjectChange>,
    tries = MAX_TRIES,
  ): Promise<ProjectError | null> {
    const stored = await this.#read(id);
    const next = await change(stored?.record ?? null);

    if ('error' in next) {
      return next.error;
    }

    if (isDeepStrictEqual(next.record, stored?.record)) {
      return null;
    }

    const isWritten =
      stored === null
        ? await this.#create(id, next.record)
        : await this.#write(id, next.record, { etagMatches: stored.etag });

    if (isWritten) {
      return null;
    }

    if (tries === 1) {
      throw new Error(`The record of the project ${id} changed all the time.`);
    }

    return this.#change(id, change, tries - 1);
  }

  async #create(id: string, record: ProjectRecord): Promise<boolean> {
    return this.#write(id, record, new Headers({ 'if-none-match': '*' }));
  }

  // The body holds the whole record, so the tag of the object changes with each part of it.
  async #write(
    id: string,
    record: ProjectRecord,
    onlyIf: Headers | R2Conditional,
  ): Promise<boolean> {
    const written = await this.#stories.put(`${PREFIX}${id}`, JSON.stringify(record), {
      customMetadata: toMetadata(record),
      onlyIf,
    });

    return written !== null;
  }

  async #read(id: string): Promise<StoredRecord | null> {
    const object = await this.#stories.get(`${PREFIX}${id}`);

    return object === null
      ? null
      : { etag: object.etag, record: PROJECT_RECORD.parse(await object.json()) };
  }

  async #listRecords(): Promise<ReadonlyMap<string, ShownRecord>> {
    const objects = await listObjects(this.#stories, {
      include: ['customMetadata'],
      prefix: PREFIX,
    });

    return new Map(
      objects.map(({ customMetadata, key }) => {
        const { branch, command, name, symbol } = METADATA.parse(customMetadata);

        return [
          key.slice(PREFIX.length),
          {
            defaultBranch: branch || null,
            name,
            publishCommand: command,
            symbol: symbol || null,
          },
        ];
      }),
    );
  }

  async #listEnds(): Promise<ReadonlyMap<string, string>> {
    const objects = await listObjects(this.#stories, { prefix: END_PREFIX });

    return new Map(objects.map(({ key, uploaded }) => [key, uploaded.toISOString()]));
  }
}
