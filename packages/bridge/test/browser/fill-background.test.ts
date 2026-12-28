import { afterEach, expect, it } from 'vitest';

import { fillBackground } from '#src/fill-background.ts';

const root = document.documentElement;

function readBackground(): string {
  return getComputedStyle(root).backgroundColor;
}

afterEach(() => {
  root.removeAttribute('style');
  document.body.removeAttribute('style');
});

it('gives a page without a background the one of a browser', () => {
  root.style.colorScheme = 'light';

  fillBackground(document);

  expect(readBackground()).toBe('rgb(255, 255, 255)');
});

it('gives a dark page without a background a dark one', () => {
  root.style.colorScheme = 'dark';

  fillBackground(document);

  expect(readBackground()).toBe('rgb(18, 18, 18)');
});

it('leaves a page with a background of its own as it is', () => {
  document.body.style.backgroundColor = 'rgb(1, 2, 3)';

  fillBackground(document);

  expect(readBackground()).toBe('rgba(0, 0, 0, 0)');
});
