import type { Browser, BrowserContext, Frame, Page } from 'playwright-core';

import { RUNS_VARIABLE } from '@soba/bridge/code-map';
import { PAGE_OPENED } from '@soba/bridge/page-load';
import { MAX_PAGE_HEIGHT } from '@soba/config';
import { chromium } from 'playwright-core';
import { z } from 'zod';

import type { DrawnPage, PageAddress } from './drawn-page.ts';

import { isBlank } from './picture-difference.ts';
import { readPixels } from './read-pixels.ts';

const LONGEST_LOAD_MS = 20_000;

// A page goes on to fill itself after it told the end of its load. It rests when this many looks in a row show
// the same, and more than one colour.
const LOOK_INTERVAL_MS = 170;
const EQUAL_LOOKS = 3;

// A page with a clock never rests.
const MOST_LOOKS = 20;

// A page with a part as high as the window gets longer each time that the window grows.
const MOST_GROWTHS = 3;

// No board has a page at this path, so nothing else can stand there.
const FRAME_PATH = '/soba-comparison';

const PAGE_USE = z.object({ classes: z.array(z.string()), functions: z.array(z.number()) });
const PAGE_HEIGHT = z.number().nullable();

interface DrawerOptions {
  readonly boardAddress: string;
  readonly height: number;
  readonly width: number;
}

// Stands in for the board: one frame, and what the page told in two variables. The page has another origin, so it
// cannot reach them.
function writeFramePage(pageAddress: string): string {
  return `<!doctype html>
<style>* { margin: 0; } iframe { border: 0; display: block; height: 100vh; width: 100vw; }</style>
<script>
  addEventListener('message', ({ data, ports: [port] }) => {
    if (data === ${JSON.stringify(PAGE_OPENED)} && port !== undefined) {
      port.onmessage = ({ data: message }) => {
        if (message.type === 'load-end') globalThis.isLoaded = true;
        if (message.type === 'page-height') globalThis.wholeHeight = message.page.height + message.hiddenHeight;
      };
    }
  });
</script>
<iframe src="${pageAddress.replaceAll('&', '&amp;')}"></iframe>`;
}

// The page of a story, in the frame around it.
function findStoryFrame(page: Page): Frame {
  const [frame] = page.mainFrame().childFrames();

  if (frame === undefined) {
    throw new Error('The page has no frame.');
  }

  return frame;
}

// Which code the page used until now.
async function readUse(page: Page): Promise<z.infer<typeof PAGE_USE>> {
  const use = await findStoryFrame(page).evaluate(
    `({
      classes: [...new Set([...document.querySelectorAll('[class]')].flatMap(({ classList }) => [...classList]))],
      functions: [...globalThis.${RUNS_VARIABLE}],
    })`,
  );

  return PAGE_USE.parse(use);
}

async function takePicture(page: Page): Promise<Buffer> {
  return page.screenshot({ animations: 'disabled' });
}

interface Look {
  readonly equalCount: number;
  readonly looksLeft: number;
  readonly picture: Buffer;
}

async function watchUntilRest(page: Page, look: Look): Promise<Buffer> {
  if (look.looksLeft === 0) {
    return look.picture;
  }

  // A slow page can stay empty for a while after it told the end of its load.
  if (look.equalCount >= EQUAL_LOOKS && !isBlank(await readPixels(look.picture))) {
    return look.picture;
  }

  await page.waitForTimeout(LOOK_INTERVAL_MS);

  const picture = await takePicture(page);

  return watchUntilRest(page, {
    equalCount: picture.equals(look.picture) ? look.equalCount + 1 : 0,
    looksLeft: look.looksLeft - 1,
    picture,
  });
}

async function waitForRest(page: Page): Promise<Buffer> {
  return watchUntilRest(page, {
    equalCount: 0,
    looksLeft: MOST_LOOKS,
    picture: await takePicture(page),
  });
}

interface Growth {
  readonly growthsLeft: number;
  readonly picture: Buffer;
  readonly size: { readonly height: number; readonly width: number };
}

// A change below the foot of the window is a change too.
async function showToEnd(page: Page, { growthsLeft, picture, size }: Growth): Promise<Buffer> {
  const told = PAGE_HEIGHT.parse(await page.evaluate('globalThis.wholeHeight ?? null'));
  const height = Math.min(MAX_PAGE_HEIGHT, told ?? 0);

  if (growthsLeft === 0 || height <= size.height) {
    return picture;
  }

  const grown = { height, width: size.width };

  await page.setViewportSize(grown);

  return showToEnd(page, {
    growthsLeft: growthsLeft - 1,
    picture: await waitForRest(page),
    size: grown,
  });
}

// Draws pages in the installed Google Chrome, without a window, and tells which code each one used.
export class PageDrawer implements AsyncDisposable {
  readonly #browser: Browser;
  readonly #options: DrawerOptions;

  private constructor(browser: Browser, options: DrawerOptions) {
    this.#browser = browser;
    this.#options = options;
  }

  public static async open(options: DrawerOptions): Promise<PageDrawer> {
    try {
      return new PageDrawer(await chromium.launch({ channel: 'chrome' }), options);
    } catch (error) {
      throw new Error('Google Chrome did not start. Soba compares the pages with it.', {
        cause: error,
      });
    }
  }

  // Pictures of two versions of Chrome differ.
  public get name(): string {
    const { height, width } = this.#options;

    return `chrome ${this.#browser.version()} ${String(width)}x${String(height)}`;
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    await this.#browser.close();
  }

  // Null for a page that does not load.
  public async draw(address: PageAddress): Promise<DrawnPage | null> {
    const { height, width } = this.#options;

    // Each page has a storage of its own, so no page sees what another one left.
    await using context = await this.#browser.newContext({
      permissions: ['local-network-access'],
      reducedMotion: 'reduce',
      viewport: { height, width },
    });

    await context.addInitScript(`globalThis.${RUNS_VARIABLE} = new Set();`);

    try {
      return await this.#drawIn(context, address);
    } catch {
      return null;
    }
  }

  async #drawIn(context: BrowserContext, address: PageAddress): Promise<DrawnPage> {
    const page = await context.newPage();
    const frameAddress = `${this.#options.boardAddress}${FRAME_PATH}`;

    await page.route(frameAddress, async (route) => {
      await route.fulfill({ body: writeFramePage(address), contentType: 'text/html' });
    });

    await page.goto(frameAddress, { waitUntil: 'commit' });
    await page.waitForFunction('globalThis.isLoaded', undefined, { timeout: LONGEST_LOAD_MS });

    const picture = await showToEnd(page, {
      growthsLeft: MOST_GROWTHS,
      picture: await waitForRest(page),
      size: this.#options,
    });

    return {
      ...(await readUse(page)),
      picture,
    };
  }
}
