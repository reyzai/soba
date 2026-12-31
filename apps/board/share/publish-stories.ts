import type { Config } from '@soba/config';

import { CLIENT_CONFIG, CONFIG_FILE } from '@soba/config';
import { createHash } from 'node:crypto';
import { createReadStream, openAsBlob } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { isDeepStrictEqual } from 'node:util';
import pMap from 'p-map';

import type { BoardClient } from './board-client.ts';
import type { Storybook, StoryFile } from './storybook.ts';

import { findStoryFiles, listStoryFiles } from './storybook.ts';
import { STORYBOOKS_FILE } from './storybooks-file.ts';

const FILES_AT_ONCE = 8;

interface Stories {
  // The settings that the board shows the stories with. Without them, it takes the ones of the server.
  readonly config: Config | undefined;
  readonly storybooks: readonly Storybook[];
}

interface UploadedVersion {
  readonly id: string;
  readonly uploadedCount: number;
}

interface HashedFile extends StoryFile {
  readonly hash: string;
}

async function hashFile(file: StoryFile): Promise<HashedFile> {
  const hash = createHash('sha256');

  await pipeline(createReadStream(file.source), hash);

  return { ...file, hash: hash.digest('hex') };
}

function hashText(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

// The files that a version has beside its Storybooks. The page of the board reads both.
function writeVersionFiles({
  config,
  storybooks,
}: Stories): readonly (readonly [string, string])[] {
  const list = JSON.stringify({ prefixes: storybooks.map(({ prefix }) => prefix) });

  return [
    [STORYBOOKS_FILE, list],
    ...(config === undefined
      ? []
      : [[CONFIG_FILE, JSON.stringify(CLIENT_CONFIG.parse(config))] as const]),
  ];
}

async function uploadStories(
  server: BoardClient,
  files: readonly StoryFile[],
  stories: Stories,
): Promise<UploadedVersion> {
  const versionFiles = writeVersionFiles(stories);
  const texts = new Map(versionFiles.map(([, text]) => [hashText(text), text]));
  const hashedFiles = await pMap(files, hashFile, { concurrency: FILES_AT_ONCE });
  const sources = new Map(hashedFiles.map(({ hash, source }) => [hash, source]));

  const { id, missing } = await server.createVersion(
    Object.fromEntries([
      ...hashedFiles.map(({ hash, path }) => [path, hash] as const),
      ...versionFiles.map(([path, text]) => [path, hashText(text)] as const),
    ]),
  );

  // The server checks the content of each file against its hash.
  await pMap(
    missing,
    async (hash) => {
      const source = sources.get(hash);
      const text = texts.get(hash) ?? '';
      const content = source === undefined ? new Blob([text]) : await openAsBlob(source);

      await server.uploadFile(hash, content);
    },
    { concurrency: FILES_AT_ONCE },
  );

  return { id, uploadedCount: missing.length };
}

/*
 * Uploads a version, and leaves the one that the board shows. A new build can replace the files while the client reads them, and `rm` takes a folder away file
 * by file. So the upload counts only when the files are the same after the upload as before it.
 */
export async function uploadVersion(
  server: BoardClient,
  stories: Stories,
): Promise<UploadedVersion> {
  const { storybooks } = stories;
  const files = await listStoryFiles(storybooks);
  const [upload] = await Promise.allSettled([uploadStories(server, files, stories)]);

  if (!isDeepStrictEqual(await findStoryFiles(storybooks), files)) {
    throw new Error('The build changed during the upload, so nothing is published.');
  }

  if (upload.status === 'rejected') {
    throw upload.reason;
  }

  return upload.value;
}

export async function publishStories(
  server: BoardClient,
  stories: Stories,
): Promise<UploadedVersion> {
  const upload = await uploadVersion(server, stories);

  await server.publishVersion(upload.id);

  return upload;
}
