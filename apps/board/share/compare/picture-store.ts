import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PNG } from 'pngjs';

import type { PictureDifference } from './picture-difference.ts';

import { comparePictures } from './picture-difference.ts';
import { removeOtherFiles } from './remove-other-files.ts';

const FILE_END = '.png';

// Takes the content of a PNG file.
async function readPixels(file: Buffer): Promise<PNG> {
  const picture = new PNG();
  const untilParsed = once(picture, 'parsed');

  picture.end(file);
  await untilParsed;

  return picture;
}

// The pictures of the pages of one Storybook. A picture that several builds share is there once, with its hash as its
// name.
export class PictureStore {
  readonly #folder: string;
  // What a look at the pixels of two pictures found.
  readonly #knownPairs = new Map<string, PictureDifference>();

  public constructor(folder: string) {
    this.#folder = folder;
  }

  public async save(picture: Buffer): Promise<string> {
    const hash = createHash('sha256').update(picture).digest('hex');
    const file = this.#toFile(hash);

    try {
      await access(file);
    } catch {
      await mkdir(this.#folder, { recursive: true });
      await writeFile(file, picture);
    }

    return hash;
  }

  // A picture that is gone is like no other one.
  public async compare(one: string, other: string): Promise<PictureDifference> {
    if (one === other) {
      return 'none';
    }

    const pair = [one, other].toSorted().join(' ');
    const known = this.#knownPairs.get(pair);

    if (known !== undefined) {
      return known;
    }

    try {
      const [first, last] = await Promise.all([this.#read(one), this.#read(other)]);
      const difference = comparePictures(first, last);

      this.#knownPairs.set(pair, difference);

      return difference;
    } catch {
      return 'clear';
    }
  }

  public async removeOthers(hashes: ReadonlySet<string>): Promise<void> {
    await removeOtherFiles(this.#folder, FILE_END, hashes);
  }

  async #read(hash: string): Promise<PNG> {
    return readPixels(await readFile(this.#toFile(hash)));
  }

  #toFile(hash: string): string {
    return path.join(this.#folder, `${hash}${FILE_END}`);
  }
}
