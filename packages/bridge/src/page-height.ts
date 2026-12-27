import type { PageHeight } from './messages.ts';

type SendHeight = (height: PageHeight) => void;

const SCROLLABLE_OVERFLOW = /auto|scroll/u;

// The page can have a scrolled part at each of these, which split its width into four. A page with a list
// beside a form has two.
const SPLIT_COUNT = 4;

// The scrolled part is a main one when it has at least this much of the height of the window. A list with a
// small height of its own stays as it is in a higher page.
const MIN_PART_RATIO = 0.5;

// Tells the board how much of the page is out of view, now and after each change of its size or its
// content. A page that rests does no work.
export class PageHeightWatch {
  #contents: ReadonlySet<Element> = new Set();
  #isWaiting = false;
  readonly #observer = new ResizeObserver(() => {
    this.#sendSoon();
  });
  readonly #sendHeight: SendHeight;
  #sent = '';

  public constructor(sendHeight: SendHeight) {
    this.#sendHeight = sendHeight;
  }

  public start(): void {
    globalThis.addEventListener(
      'resize',
      () => {
        this.#sendSoon();
      },
      { passive: true },
    );

    // A page often puts its scrolled part there only after its data. No size that the watch knows changes then.
    new MutationObserver(() => {
      this.#sendSoon();
    }).observe(document.body, { childList: true, subtree: true });

    this.#send();
  }

  // The document, and each scrolled part that fills most of the page. An app often has a fixed frame, and only
  // the part in its middle scrolls.
  #findScrolledParts(): readonly Element[] {
    const parts = new Set([document.scrollingElement ?? document.documentElement]);

    for (let split = 1; split < SPLIT_COUNT; split += 1) {
      for (const part of this.#listScrolledParts((innerWidth * split) / SPLIT_COUNT)) {
        parts.add(part);
      }
    }

    return [...parts];
  }

  #listScrolledParts(x: number): readonly Element[] {
    const parts: Element[] = [];
    let box = document.elementFromPoint(x, innerHeight / 2);

    while (box !== null) {
      const isPart =
        box.clientHeight >= innerHeight * MIN_PART_RATIO &&
        SCROLLABLE_OVERFLOW.test(getComputedStyle(box).overflowY);

      if (isPart) {
        parts.push(box);
      }

      box = box.parentElement;
    }

    return parts;
  }

  // What the parts hold. A part itself keeps its size when its content grows.
  #listContents(parts: readonly Element[]): ReadonlySet<Element> {
    return new Set(parts.flatMap(({ children }) => [...children]));
  }

  // The observer calls once for each new element. So only a real change of the set goes to it, else each
  // call would bring the next one.
  #observe(contents: ReadonlySet<Element>): void {
    for (const element of contents.difference(this.#contents)) {
      this.#observer.observe(element);
    }

    for (const element of this.#contents.difference(contents)) {
      this.#observer.unobserve(element);
    }

    this.#contents = contents;
  }

  #send(): void {
    const parts = this.#findScrolledParts();

    const hiddenHeight = Math.max(
      ...parts.map(({ clientHeight, scrollHeight }) => scrollHeight - clientHeight),
    );

    const height = { hiddenHeight, page: { height: innerHeight, width: innerWidth } };
    const text = JSON.stringify(height);

    this.#observe(this.#listContents(parts));

    if (text !== this.#sent) {
      this.#sent = text;
      this.#sendHeight(height);
    }
  }

  // Once for each frame, because one change of a page gives many events.
  #sendSoon(): void {
    if (this.#isWaiting) {
      return;
    }

    this.#isWaiting = true;

    requestAnimationFrame(() => {
      this.#isWaiting = false;
      this.#send();
    });
  }
}
