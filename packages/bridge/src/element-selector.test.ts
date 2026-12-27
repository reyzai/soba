import { afterEach, expect, it } from 'vitest';

import { findElement, toSelector } from './element-selector.ts';

function showPage(html: string): void {
  document.body.innerHTML = html;
}

function readSelector(selector: string): string {
  const element = document.querySelector(selector);

  if (element === null) {
    throw new Error(`The page has no ${selector}.`);
  }

  return toSelector(element);
}

afterEach(() => {
  showPage('');
});

const TURKISH_PAGE = `
  <main>
    <section><button class="bg-white" data-slot="button">Vazgeç</button></section>
    <section><button class="bg-white" data-slot="button" id="wanted">Kaydet</button></section>
  </main>`;

it('finds the same element after the page changed its language and its look', () => {
  showPage(TURKISH_PAGE.replace('id="wanted"', 'aria-label="Kaydet" data-state="open"'));

  const selector = readSelector('section:last-child button');

  showPage(TURKISH_PAGE.replaceAll('bg-white', 'bg-black').replace('Kaydet', 'Speichern'));

  expect(findElement(selector)?.id).toBe('wanted');
});

it('finds no element when the page has it no more', () => {
  showPage(TURKISH_PAGE);

  const selector = readSelector('#wanted');

  showPage('<main><p>Empty</p></main>');

  expect(findElement(selector)).toBeNull();
});

it('takes no part in a page where the selector fits two elements', () => {
  showPage('<main><button data-slot="button">Save</button></main>');

  const selector = readSelector('button');

  showPage(
    '<main><button data-slot="button">A</button><button data-slot="button">B</button></main>',
  );

  expect(findElement(selector)).toBeNull();
});

it('reads a broken selector as no element', () => {
  expect(findElement('main >')).toBeNull();
});
