import type { snapdom } from '@zumer/snapdom';

import type { PagePicture } from './messages.ts';

import { MAX_PICTURE_BYTES } from './messages.ts';
import { readPage, waitForRest } from './page-rest.ts';

type DrawnPicture = Omit<PagePicture, 'messages' | 'points'>;
type Snapdom = typeof snapdom;

const LONGEST_WAIT_MS = 8000;
const MOST_DRAWS = 3;

// A skeleton gives way to its content, for example once a file is there. A pulsing dot stays.
const LOOP_REST_MS = 2000;
const JPEG_QUALITY = 0.85;

// The library draws these wrong, and it does not say so.
const HARD_TO_DRAW = [
  'audio[controls]',
  'input[type="date"]',
  'input[type="datetime-local"]',
  'input[type="month"]',
  'input[type="time"]',
  'input[type="week"]',
  'meter',
  'progress',
  'video',
].join(',');

const SAMPLE_SIDE = 32;
const CHANNELS = 4;
const OPAQUE = 255;

interface Sample {
  // One colour is a page that the library did not draw.
  readonly isBlank: boolean;
  readonly isOpaque: boolean;
}

function readSample(canvas: HTMLCanvasElement): Sample {
  const small = new OffscreenCanvas(SAMPLE_SIDE, SAMPLE_SIDE).getContext('2d');

  if (small === null) {
    return { isBlank: true, isOpaque: true };
  }

  small.drawImage(canvas, 0, 0, SAMPLE_SIDE, SAMPLE_SIDE);

  const { data } = small.getImageData(0, 0, SAMPLE_SIDE, SAMPLE_SIDE);

  return {
    isBlank: data.every((value, index) => value === data[index % CHANNELS]),
    isOpaque: data.every((value, index) => index % CHANNELS !== CHANNELS - 1 || value === OPAQUE),
  };
}

// The content of an element with a closed shadow root is out of reach, also for the library.
function isClosed({ childNodes, localName, shadowRoot }: Element): boolean {
  return (
    shadowRoot === null && childNodes.length === 0 && customElements.get(localName) !== undefined
  );
}

// WebGL drops what it drew, so its canvas can be empty for everyone who reads it.
function canDraw(element: Element): boolean {
  if (element instanceof HTMLCanvasElement) {
    return element.width > 0 && element.height > 0 && !readSample(element).isBlank;
  }

  return !element.matches(HARD_TO_DRAW) && !isClosed(element);
}

function isPageDrawable(): boolean {
  return [...document.body.querySelectorAll('*')].every(
    (element) => !element.checkVisibility() || canDraw(element),
  );
}

async function writeImage(
  canvas: HTMLCanvasElement,
  type: DrawnPicture['type'],
): Promise<ArrayBuffer | undefined> {
  const { promise, resolve } = Promise.withResolvers<Blob | null>();

  canvas.toBlob(resolve, type, JPEG_QUALITY);

  const image = await promise;

  return image?.arrayBuffer();
}

// Draws the page as it stands, with one pixel for each pixel of the page. Null for a page that no picture
// shows as the browser does. A wrong picture is worse than none, so each doubt is a null.
async function drawPage(snapdom: Snapdom): Promise<DrawnPicture | null> {
  const page = { height: innerHeight, width: innerWidth };

  // Without `fast`, the page works on while the library reads it. The board shares its thread in WebKit.
  const capture = await snapdom(document.documentElement, {
    clip: 'viewport',
    dpr: 1,
    embedFonts: true,
    fast: false,
    reconcile: true,
  });

  const canvas = await capture.toCanvas({ dpr: 1 });
  const { isBlank, isOpaque } = readSample(canvas);
  const hasSize = canvas.width === page.width && canvas.height === page.height;

  // The library writes a warning for each part that it left out, such as a picture of another origin.
  if (isBlank || !hasSize || capture.warnings.length > 0) {
    return null;
  }

  // JPEG has no transparency, and the card shows through a page without a background.
  const type = isOpaque ? 'image/jpeg' : 'image/png';
  const bytes = await writeImage(canvas, type);

  return bytes === undefined || bytes.byteLength > MAX_PICTURE_BYTES ? null : { bytes, page, type };
}

// An animation can begin while the library reads the page, for example on a busy computer. The picture then shows the
// middle of it, so the page draws itself again.
async function drawAtRest(snapdom: Snapdom, drawsLeft: number): Promise<DrawnPicture | null> {
  const isAtRest =
    drawsLeft > 0 &&
    (await waitForRest({ longestWaitMs: LONGEST_WAIT_MS, loopRestMs: LOOP_REST_MS }));

  if (!isAtRest) {
    return null;
  }

  const before = readPage();
  const picture = isPageDrawable() ? await drawPage(snapdom) : null;

  return readPage() === before ? picture : drawAtRest(snapdom, drawsLeft - 1);
}

// Null also for a page that does not come to rest, or that loads.
export async function takePicture(): Promise<DrawnPicture | null> {
  try {
    // A bundler can add the file of the library to the head of the page. So this comes before the page rests, or the
    // first picture would always count as one of a page that changed.
    const { snapdom } = await import('@zumer/snapdom');

    return await drawAtRest(snapdom, MOST_DRAWS);
  } catch {
    // A canvas with a part of another origin gives nothing back.
    return null;
  }
}
