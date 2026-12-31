import { afterEach, expect, it } from 'vitest';

import { watchLinks } from './watch-links.ts';

let paths: string[] = [];

watchLinks((path) => {
  paths.push(path);
});

function stopEvent(event: Event): void {
  event.preventDefault();
}

// Answers whether the browser would follow the link.
function press(html: string): boolean {
  document.body.innerHTML = html;

  const event = new MouseEvent('click', { bubbles: true, cancelable: true, composed: true });

  document.querySelector('a, a *')?.dispatchEvent(event);

  return !event.defaultPrevented;
}

afterEach(() => {
  paths = [];
  document.body.innerHTML = '';
});

it.each([
  ['/orders', '/orders'],
  ['orders?page=2#last', '/orders?page=2#last'],
  ['#cabin', '#cabin'],
])('tells the board of the link %s, and keeps the page', (href, path) => {
  expect(press(`<a href="${href}" target="_self">Go</a>`)).toBe(false);
  expect(paths).toStrictEqual([path]);
});

it('goes to a section of the page itself', () => {
  expect(press('<a href="#terms">Terms</a><h2 id="terms">Terms</h2>')).toBe(false);
  expect(paths).toStrictEqual([]);
});

it.each(['https://example.org/', 'mailto:team@example.org'])('leaves %s to the browser', (href) => {
  expect(press(`<a href="${href}">Go</a>`)).toBe(true);
  expect(paths).toStrictEqual([]);
});

it('leaves a file to the browser', () => {
  expect(press('<a download href="/ticket.pdf">Ticket</a>')).toBe(true);
  expect(paths).toStrictEqual([]);
});

it('leaves a link to the router of the story', () => {
  document.body.addEventListener('click', stopEvent);
  press('<a href="/orders">Orders</a>');
  document.body.removeEventListener('click', stopEvent);

  expect(paths).toStrictEqual([]);
});
