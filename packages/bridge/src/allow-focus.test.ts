import { afterEach, expect, it } from 'vitest';

import { allowFocus } from './allow-focus.ts';

allowFocus();

function addButton(): HTMLButtonElement {
  const button = document.createElement('button');

  document.body.append(button);

  return button;
}

afterEach(() => {
  document.body.replaceChildren();
});

it('jumps to no element that gives its focus to another one', () => {
  const guard = addButton();
  const field = addButton();
  let count = 0;

  guard.addEventListener('focus', () => {
    count += 1;
    field.focus();
  });

  guard.focus();

  expect(document.activeElement).toBe(field);
  expect({ count, hash: location.hash }).toStrictEqual({ count: 1, hash: '' });
});
