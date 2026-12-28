import { afterEach, expect, it } from 'vitest';

import type { Point } from '#src/fit-page.ts';

import { pressPage } from '#src/press-page.ts';

function findMiddle(element: Element): Point {
  const { height, width, x, y } = element.getBoundingClientRect();

  return { x: x + width / 2, y: y + height / 2 };
}

function pressElement(selector: string): void {
  const element = document.querySelector(selector);

  if (element === null) {
    throw new Error(`The page has no ${selector}.`);
  }

  pressPage(findMiddle(element));
}

afterEach(() => {
  document.body.innerHTML = '';
});

it('gives a button each event of a press, in its order', () => {
  document.body.innerHTML = '<button><b>Save</b></button>';

  const heard: string[] = [];
  const types = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'];

  for (const type of types) {
    document.querySelector('button')?.addEventListener(type, (event) => {
      heard.push(event.type);
    });
  }

  pressElement('b');

  expect(heard).toStrictEqual(types);
  expect(document.activeElement).toBe(document.querySelector('button'));
});

it('opens a field for the keys, and checks a box by its label', () => {
  document.body.innerHTML = '<input id="name"><label>Yes <input id="yes" type="checkbox"></label>';

  pressElement('#name');

  const focused = document.activeElement?.id;

  pressElement('label');

  expect(focused).toBe('name');
  expect(document.querySelector<HTMLInputElement>('#yes')?.checked).toBe(true);
});

it('keeps the focus where it is when the element refuses it', () => {
  document.body.innerHTML = '<input id="name"><button>Bold</button>';

  document.querySelector<HTMLInputElement>('#name')?.focus();

  document.querySelector('button')?.addEventListener('mousedown', (event) => {
    event.preventDefault();
  });

  pressElement('button');

  expect(document.activeElement?.id).toBe('name');
});
