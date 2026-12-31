import { readdir, rm } from 'node:fs/promises';
import path from 'node:path';

// Removes each file whose name before `end` is not among the ones to keep.
export async function removeOtherFiles(
  folder: string,
  end: string,
  kept: ReadonlySet<string>,
): Promise<void> {
  const names = await readdir(folder).catch(() => []);
  const old = names.filter((name) => !kept.has(path.basename(name, end)));

  await Promise.all(old.map(async (name) => rm(path.join(folder, name), { force: true })));
}
