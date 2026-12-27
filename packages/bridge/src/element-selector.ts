import { attr, finder } from '@medv/finder';

// These stay the same in each language, theme and size. A class changes with the look, and a label
// with the language.
const STABLE_ATTRIBUTES = new Set(['data-slot', 'data-testid', 'href', 'name', 'role']);

// After this the search gives the full path to the element.
const SEARCH_LIMIT_MS = 100;

export function toSelector(element: Element): string {
  return finder(element, {
    attr: (name, value) => STABLE_ATTRIBUTES.has(name) && attr(name, value),
    className: () => false,
    timeoutMs: SEARCH_LIMIT_MS,
  });
}

// A selector that fits two elements names none of them. It comes from the server, so it can be broken.
export function findElement(selector: string): Element | null {
  try {
    const [element = null, ...others] = document.querySelectorAll(selector);

    return others.length === 0 ? element : null;
  } catch {
    return null;
  }
}
