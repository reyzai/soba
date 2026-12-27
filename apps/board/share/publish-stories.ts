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

async function uploadStories(
  server: BoardClient,
  files: readonly StoryFile[],
  storybooks: readonly Storybook[],
): Promise<UploadedVersion> {
  const list = JSON.stringify({ prefixes: storybooks.map(({ prefix }) => prefix) });
  const listHash = createHash('sha256').update(list).digest('hex');
  const hashedFiles = await pMap(files, hashFile, { concurrency: FILES_AT_ONCE });
  const sources = new Map(hashedFiles.map(({ hash, source }) => [hash, source]));
  const manifest = Object.fromEntries(hashedFiles.map(({ hash, path }) => [path, hash]));

  const { id, missing } = await server.createVersion({ ...manifest, [STORYBOOKS_FILE]: listHash });

  // The server checks the content of each file against its hash.
  await pMap(
    missing,
    async (hash) => {
      const source = sources.get(hash);
      const content = source === undefined ? new Blob([list]) : await openAsBlob(source);

      await server.uploadFile(hash, content);
    },
    { concurrency: FILES_AT_ONCE },
  );

  return { id, uploadedCount: missing.length };
}

/*
 * A new build can replace the files while the client reads them, and `rm` takes a folder away file
 * by file. So the version goes live only when the files are the same after the upload as before it.
 */
export async function publishStories(
  server: BoardClient,
  storybooks: readonly Storybook[],
): Promise<UploadedVersion> {
  const files = await listStoryFiles(storybooks);
  const [upload] = await Promise.allSettled([uploadStories(server, files, storybooks)]);

  if (!isDeepStrictEqual(await findStoryFiles(storybooks), files)) {
    throw new Error('The build changed during the upload, so nothing is published.');
  }

  if (upload.status === 'rejected') {
    throw upload.reason;
  }

  await server.publishVersion(upload.value.id);

  return upload.value;
}
