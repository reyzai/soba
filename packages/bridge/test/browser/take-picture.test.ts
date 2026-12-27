import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Point } from '#src/fit-page.ts';
import type { PagePicture } from '#src/messages.ts';

import { readPage } from '#src/page-rest.ts';
import { takePicture } from '#src/take-picture.ts';

type Color = readonly number[];

const FULL = 255;
const RED = [FULL, 0, 0, FULL];
const BLUE = [0, 0, FULL, FULL];
const WHITE = [FULL, FULL, FULL, FULL];
const CLEAR = [0, 0, 0, 0];

// The boxes stand in from the edge of the page by 20 pixels.
const IN_MARGIN = { x: 10, y: 10 };
const IN_BOX = { x: 30, y: 60 };
const AT_END_OF_CHART = { x: 210, y: 60 };
const AT_END_OF_CANVAS = { x: 210, y: 140 };
const CHART_WIDTH = 200;

// JPEG changes each colour a little.
const COLOR_ERROR = 6;

const LONG_WAIT_MS = 20_000;
const DRAW_MS = 700;
const DRAW_EVERY_MS = 20;
const TICK_MS = 100;

function showPage(html: string, background = 'white'): void {
  document.documentElement.style.background = background;
  document.body.style.margin = '20px';
  document.body.innerHTML = html;
}

function toBox(style: string): string {
  return `<div style="height: 100px; ${style}"></div>`;
}

async function readColor(
  picture: Pick<PagePicture, 'bytes' | 'type'> | null,
  { x, y }: Point,
): Promise<Color> {
  if (picture === null) {
    throw new Error('The page gave no picture.');
  }

  const image = await createImageBitmap(new Blob([picture.bytes], { type: picture.type }));
  const canvas = new OffscreenCanvas(image.width, image.height).getContext('2d');

  canvas?.drawImage(image, 0, 0);

  return [...(canvas?.getImageData(x, y, 1, 1).data ?? [])];
}

function expectColor(color: Color, wanted: Color): void {
  const error = Math.max(...color.map((value, index) => Math.abs(value - (wanted[index] ?? 0))));

  expect(error).toBeLessThanOrEqual(COLOR_ERROR);
}

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
  document.documentElement.removeAttribute('style');
});

// A page that changed under its drawing draws itself again.
it('counts nothing that the drawing leaves in the page as a change of it', async () => {
  showPage(toBox('background: red'));

  const before = readPage();

  await takePicture();

  expect(readPage()).toBe(before);
});

it('shows the window of the page, with its margins', async () => {
  showPage(toBox('background: red; width: 100px'));

  const picture = await takePicture();

  expect(picture?.page).toStrictEqual({ height: innerHeight, width: innerWidth });
  expectColor(await readColor(picture, IN_MARGIN), WHITE);
  expectColor(await readColor(picture, IN_BOX), RED);
});

it('shows a scrolled part where it stands', async () => {
  showPage(
    `<main style="height: 100px; overflow: auto">${toBox('background: red')}${toBox('background: blue')}</main>`,
  );

  document.querySelector('main')?.scrollTo({ behavior: 'instant', top: 100 });

  expectColor(await readColor(await takePicture(), IN_BOX), BLUE);
});

// A chart that grows to its full width.
function startChart(bar: HTMLElement | null): void {
  const startedAt = performance.now();

  function drawStep(): void {
    const drawn = Math.min(1, (performance.now() - startedAt) / DRAW_MS);

    if (bar !== null) {
      bar.style.width = `${drawn * CHART_WIDTH}px`;
    }

    if (drawn < 1) {
      setTimeout(drawStep, DRAW_EVERY_MS);
    }
  }

  drawStep();
}

// The library puts a frame of its own in the page while it reads the page.
async function waitForReading(): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<undefined>();

  const observer = new MutationObserver(() => {
    resolve(undefined);
  });

  observer.observe(document.body, { childList: true });
  await promise;
  observer.disconnect();
}

describe('A page with a chart', () => {
  it('waits until the chart is drawn', async () => {
    showPage(`${toBox('background: red; width: 0px')}${toBox('background: blue')}`);
    startChart(document.querySelector('div'));

    expectColor(await readColor(await takePicture(), AT_END_OF_CHART), RED);
  });

  it('draws itself again when the chart begins under its drawing', async () => {
    showPage(`${toBox('background: red; width: 1px')}${toBox('background: blue')}`);

    const picture = takePicture();

    await waitForReading();
    startChart(document.querySelector('div'));

    expectColor(await readColor(await picture, AT_END_OF_CHART), RED);
  });
});

it('waits for a canvas that still draws itself', async () => {
  showPage(`${toBox('background: red')}<canvas height="100" width="${CHART_WIDTH}"></canvas>`);

  const chart = document.querySelector('canvas');
  const context = chart?.getContext('2d');
  const startedAt = performance.now();

  const timer = setInterval(() => {
    const drawn = Math.min(1, (performance.now() - startedAt) / DRAW_MS);

    if (chart && context) {
      context.fillStyle = 'blue';
      context.fillRect(0, 0, drawn * CHART_WIDTH, chart.height / 2);
    }

    if (drawn === 1) {
      clearInterval(timer);
    }
  }, DRAW_EVERY_MS);

  expectColor(await readColor(await takePicture(), AT_END_OF_CANVAS), BLUE);
});

it('keeps a page without a background transparent', async () => {
  showPage(toBox('background: red; width: 100px'), 'none');

  const picture = await takePicture();

  expect(await readColor(picture, IN_MARGIN)).toStrictEqual(CLEAR);
  expect(await readColor(picture, IN_BOX)).toStrictEqual(RED);
});

describe('A page that no picture shows as it is', () => {
  const box = toBox('background: red');

  it.each([
    ['has one colour only', ''],
    ['has a picture that nobody can read', `${box}<img alt="" src="https://pages.invalid/a.png">`],
    ['has a native field of a date', `${box}<input type="date">`],
    ['has a video', `${box}<video controls></video>`],
    ['has a canvas that gives nothing back', `${box}<canvas width="50" height="50"></canvas>`],
  ])('gives none when it %s', async (_name, html) => {
    showPage(html);

    expect(await takePicture()).toBeNull();
  });

  it('gives none when the browser refuses to read a canvas', async () => {
    showPage(`${box}<canvas width="50" height="50"></canvas>`);

    // The browser refuses to read a canvas with an element of the page from a file in it.
    const file = `<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50"><foreignObject width="50" height="50"/></svg>`;
    const image = document.createElement('img');

    image.src = URL.createObjectURL(new Blob([file], { type: 'image/svg+xml' }));
    await image.decode();

    const canvas = document.querySelector('canvas');

    canvas?.getContext('2d')?.drawImage(image, 0, 0);

    expect(() => canvas?.toDataURL()).toThrow('Tainted');

    expect(await takePicture()).toBeNull();
  });

  it('gives none when an element hides its content', async () => {
    customElements.define(
      'closed-part',
      class extends HTMLElement {
        public constructor() {
          super();

          this.attachShadow({ mode: 'closed' }).innerHTML = '<b>Hidden</b>';
        }
      },
    );

    showPage(`${box}<closed-part></closed-part>`);

    expect(await takePicture()).toBeNull();
  });

  it('gives none when it never stops to change', async () => {
    vi.useFakeTimers({
      toFake: ['cancelAnimationFrame', 'performance', 'requestAnimationFrame', 'setInterval'],
    });

    showPage(`${box}<time>0</time>`);

    const clock = document.querySelector('time');

    setInterval(() => {
      clock?.replaceChildren(String(performance.now()));
    }, TICK_MS);

    const picture = takePicture();

    await vi.advanceTimersByTimeAsync(LONG_WAIT_MS);

    expect(await picture).toBeNull();
  });
});
