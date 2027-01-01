import { once } from 'node:events';
import { PNG } from 'pngjs';

// Takes the content of a PNG file.
export async function readPixels(file: Buffer): Promise<PNG> {
  const picture = new PNG();
  const untilParsed = once(picture, 'parsed');

  picture.end(file);
  await untilParsed;

  return picture;
}
