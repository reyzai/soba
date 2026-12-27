import type { Browser, Page } from 'playwright-core';
import type { z } from 'zod';

import { LOAD_END, PAGE_OPENED } from '@soba/bridge/page-load';
import { chromium, errors as playwrightErrors } from 'playwright-core';

import { readJson } from '#src/read-json.ts';

const LONGEST_SIDE = 1600;
const LONGEST_LOAD_MS = 20_000;

// No board has a page at this path, so nothing else can stand there.
const FRAME_PATH = '/soba-screenshot';

const PAGE_ERRORS = LOAD_END.pick({ error: true, pressError: true });

type PageErrors = z.infer<typeof PAGE_ERRORS>;

interface ScreenshotOptions {
  readonly boardAddress: string;
  readonly height: number;
  readonly pageAddress: string;
  readonly width: number;
}

interface Screenshot {
  readonly errors: PageErrors;
  // A PNG file.
  readonly picture: Buffer;
}

/*
 * A page tells the end of its load only to a board around it. So this stands in for the board: one frame, and
 * the message in a variable. The page has another origin, so it cannot reach that variable.
 */
function writeFramePage(pageAddress: string): string {
  return `<!doctype html>
<style>* { margin: 0; } iframe { border: 0; display: block; height: 100vh; width: 100vw; }</style>
<script>
  addEventListener('message', ({ data, ports: [port] }) => {
    if (data === ${JSON.stringify(PAGE_OPENED)} && port !== undefined) {
      port.onmessage = ({ data: message }) => {
        if (message.type === 'load-end') globalThis.loadEnd = JSON.stringify(message);
      };
    }
  });
</script>
<iframe src="${pageAddress.replaceAll('&', '&amp;')}"></iframe>`;
}

async function openChrome(): Promise<Browser> {
  try {
    return await chromium.launch({ channel: 'chrome' });
  } catch {
    throw new Error(
      'Google Chrome did not start. take_screenshot needs an installed Google Chrome.',
    );
  }
}

async function waitForLoad(page: Page): Promise<PageErrors> {
  try {
    const loadEnd = await page.waitForFunction('globalThis.loadEnd', undefined, {
      timeout: LONGEST_LOAD_MS,
    });

    const pageErrors = readJson(PAGE_ERRORS, String(await loadEnd.jsonValue()));

    return pageErrors ?? { error: 'The page told no readable end of its load.', pressError: null };
  } catch (error) {
    if (error instanceof playwrightErrors.TimeoutError) {
      return {
        error:
          'The page did not tell the end of its load in 20 seconds. Its Storybook needs the bridge of Soba.',
        pressError: null,
      };
    }

    throw error;
  }
}

// Shows one page in a browser without a window, as the board shows it.
export async function takeScreenshot({
  boardAddress,
  height,
  pageAddress,
  width,
}: ScreenshotOptions): Promise<Screenshot> {
  const frameAddress = `${boardAddress}${FRAME_PATH}`;
  const browser = await openChrome();

  try {
    const page = await browser.newPage({
      deviceScaleFactor: Math.min(1, LONGEST_SIDE / Math.max(height, width)),
      // The frame below comes from no server. Chrome then counts it as a public page, which needs a
      // permission to show one of this computer.
      permissions: ['local-network-access'],
      viewport: { height, width },
    });

    await page.route(frameAddress, async (route) => {
      await route.fulfill({ body: writeFramePage(pageAddress), contentType: 'text/html' });
    });

    // A picture or a font of the page can load without an end, and the page then still tells its own.
    await page.goto(frameAddress, { waitUntil: 'commit' });

    const errors = await waitForLoad(page);

    return { errors, picture: await page.screenshot() };
  } finally {
    await browser.close();
  }
}
