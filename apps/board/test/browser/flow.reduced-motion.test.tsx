import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import type { Way } from './render-board.tsx';

import { WIDE_WINDOW_PX } from './record-layout.ts';
import { renderFlow } from './render-board.tsx';

const MAIN = '1';
const BRANCH = '0.55';
const QUIET = '0.2';

// Two lines are near each other over 80 units where they cross at a right angle.
const NEAR = 40;
const LONGEST_CROSSING = 90;
const SAMPLE_LENGTH = 5;

const ZOOM_STEPS = 8;

const BRANCHES: readonly Way[] = [
  ['A', 'B'],
  ['B', 'C'],
  ['A', 'D'],
];

const FIT = page.getByRole('button', { name: 'Fit all states' });

function findArrow([from, to]: Way): SVGPathElement {
  const line = document.querySelector<SVGPathElement>(
    `[aria-label^="${from} to ${to}: "] g > path`,
  );

  if (line === null) {
    throw new Error(`The flow has no arrow from ${from} to ${to}.`);
  }

  return line;
}

async function waitForArrows(ways: readonly Way[]): Promise<void> {
  await expect
    .poll(() => document.querySelectorAll('.react-flow__edge g > path[stroke]').length)
    .toBe(ways.length);
}

function readStrengths(ways: readonly Way[]): readonly (string | undefined)[] {
  return ways.map((way) => {
    const { parentElement } = findArrow(way);

    return parentElement === null ? undefined : getComputedStyle(parentElement).opacity;
  });
}

function findCard(name: string): HTMLElement {
  const card = [...document.querySelectorAll<HTMLElement>('[data-card-name]')].find(
    ({ dataset }) => dataset['cardName'] === `Settings / Members / Pending invitations / ${name}`,
  );

  if (card === undefined) {
    throw new Error(`The flow has no card of ${name}.`);
  }

  return card;
}

function listPoints(line: SVGPathElement): readonly DOMPoint[] {
  return Array.from(
    { length: Math.floor(line.getTotalLength() / SAMPLE_LENGTH) },
    (_point, index) => line.getPointAtLength(index * SAMPLE_LENGTH),
  );
}

// How long one line runs beside the other or on it.
function measureNearLength(one: SVGPathElement, other: SVGPathElement): number {
  const otherPoints = listPoints(other);

  const nearPoints = listPoints(one).filter((point) =>
    otherPoints.some(({ x, y }) => Math.hypot(point.x - x, point.y - y) < NEAR),
  );

  return nearPoints.length * SAMPLE_LENGTH;
}

function isOver(one: DOMRect, other: DOMRect): boolean {
  return (
    one.left < other.right &&
    other.left < one.right &&
    one.top < other.bottom &&
    other.top < one.bottom
  );
}

interface ShownTexts {
  readonly covering: readonly string[];
  readonly shown: readonly string[];
}

// The texts that show, and those of them that stand over a card, a name or another text.
function readTexts(): ShownTexts {
  const obstacles = [...document.querySelectorAll('[data-card-name], [data-card-name] h2')].map(
    (element) => element.getBoundingClientRect(),
  );

  const texts = [...document.querySelectorAll('.react-flow__edgelabel-renderer > span')].flatMap(
    (box) => {
      const rect = box.lastElementChild?.getBoundingClientRect();

      return rect !== undefined && isOver(rect, box.getBoundingClientRect())
        ? [{ name: box.textContent, rect }]
        : [];
    },
  );

  return {
    covering: texts.flatMap(({ name, rect }) =>
      [...obstacles, ...texts.flatMap((text) => (text.name === name ? [] : [text.rect]))].some(
        (obstacle) => isOver(rect, obstacle),
      )
        ? [name]
        : [],
    ),
    shown: texts.map(({ name }) => name),
  };
}

// The texts that cover something at this zoom, or at one of the next steps.
async function listCoveringTexts(zoomSteps: number): Promise<readonly string[]> {
  const { covering } = readTexts();

  if (zoomSteps === 0) {
    return covering;
  }

  await userEvent.click(page.getByRole('button', { name: 'Zoom in' }));

  return [...covering, ...(await listCoveringTexts(zoomSteps - 1))];
}

it('keeps its arrows while a card changes', async () => {
  await renderFlow(WIDE_WINDOW_PX, BRANCHES);
  await waitForArrows(BRANCHES);

  const arrows = BRANCHES.map((way) => findArrow(way));

  await userEvent.keyboard('v');

  await expect
    .element(page.getByRole('button', { name: 'Interact' }))
    .toHaveAttribute('aria-pressed', 'true');

  expect(arrows.every(({ isConnected }) => isConnected)).toBe(true);
});

describe('The arrows of a flow', () => {
  it('are stronger on the main way than on a branch', async () => {
    await renderFlow(WIDE_WINDOW_PX, BRANCHES);
    await waitForArrows(BRANCHES);

    await expect.poll(() => readStrengths(BRANCHES)).toStrictEqual([MAIN, MAIN, BRANCH]);
  });

  it('go quiet, except those of the card under the pointer', async () => {
    await renderFlow(WIDE_WINDOW_PX, BRANCHES);
    await waitForArrows(BRANCHES);
    await userEvent.hover(findCard('D'));

    await expect.poll(() => readStrengths(BRANCHES)).toStrictEqual([QUIET, QUIET, MAIN]);

    await userEvent.hover(FIT);

    await expect.poll(() => readStrengths(BRANCHES)).toStrictEqual([MAIN, MAIN, BRANCH]);
  });

  it('stay with the card that has the focus after the pointer leaves another card', async () => {
    await renderFlow(WIDE_WINDOW_PX, BRANCHES);
    await waitForArrows(BRANCHES);
    await userEvent.click(FIT);
    await userEvent.tab();
    page.getByRole('link', { exact: true, name: 'D' }).element().focus();
    await userEvent.hover(findCard('C'));

    await expect.poll(() => readStrengths(BRANCHES)).toStrictEqual([QUIET, MAIN, QUIET]);

    await userEvent.hover(FIT);

    await expect.poll(() => readStrengths(BRANCHES)).toStrictEqual([QUIET, QUIET, MAIN]);
  });

  it('are as before after a visit to another flow', async () => {
    await renderFlow(WIDE_WINDOW_PX, BRANCHES);
    await waitForArrows(BRANCHES);
    await userEvent.tab();
    page.getByRole('link', { exact: true, name: 'D' }).element().focus();
    await expect.poll(() => readStrengths(BRANCHES)).toStrictEqual([QUIET, QUIET, MAIN]);

    location.hash = '#flow=Other';
    await waitForArrows(BRANCHES.slice(0, 1));

    location.hash = '#flow=Flow';
    await waitForArrows(BRANCHES);

    await expect.poll(() => readStrengths(BRANCHES)).toStrictEqual([MAIN, MAIN, BRANCH]);
  });
});

describe('A way back', () => {
  it.each<{ name: string; back: Way; ways: readonly Way[] }>([
    {
      back: ['C', 'A'],
      name: 'from a branch that is not the last one',
      ways: [
        ['A', 'B'],
        ['A', 'C'],
        ['A', 'D'],
      ],
    },
    {
      back: ['B', 'A'],
      name: 'in the row of the main way',
      ways: [
        ['A', 'B'],
        ['A', 'C'],
      ],
    },
    {
      back: ['E', 'A'],
      name: 'past a card with branches of its own',
      ways: [
        ['A', 'B'],
        ['C', 'D'],
        ['C', 'F'],
        ['A', 'E'],
      ],
    },
    {
      back: ['C', 'A'],
      name: 'over a column, beside a step that goes over it too',
      ways: [
        ['A', 'B'],
        ['B', 'C'],
        ['A', 'C'],
      ],
    },
    {
      back: ['D', 'A'],
      name: 'over a column, from a lower row',
      ways: [
        ['A', 'B'],
        ['B', 'C'],
        ['B', 'D'],
        ['A', 'E'],
      ],
    },
  ])('crosses each other step at a right angle, $name', async ({ back, ways }) => {
    await renderFlow(WIDE_WINDOW_PX, [...ways, back]);
    await waitForArrows([...ways, back]);

    const lengths = ways.map((way) => measureNearLength(findArrow(back), findArrow(way)));

    expect(Math.max(...lengths)).toBeLessThan(LONGEST_CROSSING);
  });
});

it('shows no text over a card, a name or another text, at any zoom', async () => {
  const ways: readonly Way[] = [
    ['A', 'B'],
    ['B', 'F'],
    ['F', 'G'],
    ['A', 'C'],
    ['C', 'D'],
    ['D', 'E'],
    ['E', 'H'],
    ['C', 'H'],
    ['H', 'C'],
  ];

  await renderFlow(WIDE_WINDOW_PX, ways);
  await waitForArrows(ways);
  await userEvent.click(FIT);

  expect(await listCoveringTexts(ZOOM_STEPS)).toStrictEqual([]);
  expect(readTexts().shown).toHaveLength(ways.length);
});

it('has each arrow in view after a press on Fit all states', async () => {
  const ways: readonly Way[] = [
    ['A', 'B'],
    ['C', 'A'],
    ['B', 'D'],
    ['A', 'D'],
  ];

  await renderFlow(WIDE_WINDOW_PX, ways);
  await waitForArrows(ways);
  await userEvent.click(FIT);

  const canvas = document.querySelector('.react-flow')?.getBoundingClientRect() ?? new DOMRect();
  const lines = ways.map((way) => findArrow(way).getBoundingClientRect());

  expect(Math.min(...lines.map(({ left }) => left))).toBeGreaterThan(canvas.left);
  expect(Math.min(...lines.map(({ top }) => top))).toBeGreaterThan(canvas.top);
});
