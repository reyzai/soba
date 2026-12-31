import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

// Makes a folder for the builds of a project. A build is no source of the next one, also in a project whose Git does not
// ignore the packages.
export async function makeBuildFolder(folder: string, name: string): Promise<string> {
  const outputFolder = path.join(folder, name);

  await mkdir(outputFolder, { recursive: true });
  await writeFile(path.join(outputFolder, '.gitignore'), '*\n');

  return outputFolder;
}
