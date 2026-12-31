import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { access, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PNG } from 'pngjs';

const FILE_END = '.png';

// Chrome draws the edge of a letter a bit different from time to time. Nobody sees a step this small in a colour, from
// 0 to 255.
const COLOR_TOLERANCE = 3;

// Takes the content of a PNG file.
async function readPixels(file: Buffer): Promise<PNG> {
  const picture = new PNG();
  const untilParsed = once(picture, 'parsed');

  picture.end(file);
  await untilParsed;

  return picture;
}

function hasSamePixels(one: PNG, other: PNG): boolean {
  return (
    one.width === other.width &&
    one.height === other.height &&
    one.data.every((value, at) => Math.abs(value - (other.data[at] ?? 0)) <= COLOR_TOLERANCE)
  );
}

// The pictures of the pages of one Storybook. A picture that several builds share is there once, with its hash as its
// name.
export class PictureStore {
  readonly #folder: string;
  // What a look at the pixels of two pictures found.
  readonly #knownPairs = new Map<string, boolean>();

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

  // Whether a person sees no difference. A picture that is gone is like no other one.
  public async isSame(one: string, other: string): Promise<boolean> {
    if (one === other) {
      return true;
    }

    const pair = [one, other].toSorted().join(' ');
    const known = this.#knownPairs.get(pair);

    if (known !== undefined) {
      return known;
    }

    try {
      const [first, last] = await Promise.all([this.#read(one), this.#read(other)]);
      const isSame = hasSamePixels(first, last);

      this.#knownPairs.set(pair, isSame);

      return isSame;
    } catch {
      return false;
    }
  }

  public async removeOthers(hashes: ReadonlySet<string>): Promise<void> {
    const names = await readdir(this.#folder).catch(() => []);
    const old = names.filter((name) => !hashes.has(path.basename(name, FILE_END)));

    await Promise.all(old.map(async (name) => rm(path.join(this.#folder, name), { force: true })));
  }

  async #read(hash: string): Promise<PNG> {
    return readPixels(await readFile(this.#toFile(hash)));
  }

  #toFile(hash: string): string {
    return path.join(this.#folder, `${hash}${FILE_END}`);
  }
}
