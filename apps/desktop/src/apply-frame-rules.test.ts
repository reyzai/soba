import { afterEach, beforeAll, expect, it } from 'vitest';

import { applyFrameRules } from '#scripts/apply-frame-rules';

beforeAll(() => {
  applyFrameRules();
});

afterEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

// The press of a person. An event of the test itself is not trusted.
function press(selector: string): Event {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true });

  Object.defineProperty(event, 'isTrusted', { value: true });
  document.querySelector(selector)?.dispatchEvent(event);

  return event;
}

it('keeps the board when a person presses a link of a story, as Storybook writes its pages', () => {
  document.head.innerHTML = '<base target="_parent">';
  document.body.innerHTML = '<a href="#product">Table lamp</a>';

  expect(press('a').defaultPrevented).toBe(true);
});

it.each(['_parent', '_top', '_TOP'])('keeps the board when a link names %s itself', (target) => {
  document.body.innerHTML = `<a href="#product" target="${target}">Table lamp</a>`;

  expect(press('a').defaultPrevented).toBe(true);
});

it('leaves a link that stays in its frame, and one that opens a window', () => {
  document.head.innerHTML = '<base target="_parent">';

  document.body.innerHTML =
    '<a href="#product" target="_self">1</a><b><a href="#b" target="_blank">2</a></b>';

  expect(press('a').defaultPrevented).toBe(false);
  expect(press('b a').defaultPrevented).toBe(false);
});

// The test DOM has no data in its drag events.
it.each(['dragover', 'drop'])('takes no link in place of the page at a %s', (name) => {
  document.body.innerHTML = '<main></main><textarea></textarea><p contenteditable><b></b></p>';

  const [onPage, onField, onText] = ['main', 'textarea', 'b'].map((selector) => {
    const event = Object.assign(new Event(name, { bubbles: true, cancelable: true }), {
      dataTransfer: new DataTransfer(),
    });

    document.querySelector(selector)?.dispatchEvent(event);

    return event.defaultPrevented;
  });

  expect({ onField, onPage, onText }).toStrictEqual({
    onField: false,
    onPage: true,
    onText: false,
  });
});
