import type { Point } from './fit-page.ts';
import type { Anchor, AnchorPoint, NamedAnchor, Row } from './messages.ts';

import { findElement, toSelector } from './element-selector.ts';

type SendPoints = (points: readonly AnchorPoint[]) => void;

// Each of these can move an element.
const LAYOUT_EVENTS = ['animationend', 'resize', 'scroll', 'transitionend'];

const ROWS = 'li, tr, [role=listitem], [role=option], [role=row]';

// Enough of a row to know it again.
const ROW_TEXT_LENGTH = 40;

// Only a selector that counts can find another row.
function readRow(element: Element, selector: string): Row | null {
  const row = selector.includes(':nth-') ? element.closest(ROWS) : null;

  return row === null
    ? null
    : {
        lang: document.documentElement.lang,
        text: row.textContent.trim().slice(0, ROW_TEXT_LENGTH),
      };
}

// An icon has many parts, and all of them stand for the icon.
function readHitElement({ x, y }: Point): Element | null {
  const element = document.elementFromPoint(x, y);

  return element?.closest('svg')?.parentElement ?? element;
}

export function findAnchor(point: Point): Anchor | null {
  const element = readHitElement(point);

  if (element === null || element === document.body || element === document.documentElement) {
    return null;
  }

  const { height, left, top, width } = element.getBoundingClientRect();
  const selector = toSelector(element);

  return {
    offset: { x: (point.x - left) / width, y: (point.y - top) / height },
    row: readRow(element, selector),
    selector,
    tag: element.localName,
  };
}

// Tells the board where the elements of its anchors are, each time one of them moves.
export class PageAnchors {
  #anchors: readonly NamedAnchor[] = [];
  readonly #mutations = new MutationObserver(() => {
    this.#sendSoon();
  });
  readonly #sendPoints: SendPoints;
  #isWaiting = false;
  #sent = '';
  #untilEnd: AbortController | undefined;

  public constructor(sendPoints: SendPoints) {
    this.#sendPoints = sendPoints;
  }

  public watch(anchors: readonly NamedAnchor[]): void {
    this.#anchors = anchors;
    this.#sent = '';

    if (anchors.length === 0) {
      this.#end();
    } else {
      this.#start();
    }

    this.#send();
  }

  public show(name: string): void {
    const anchor = this.#anchors.find((other) => other.name === name);
    const element = anchor === undefined ? null : this.#findAnchored(anchor);

    element?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // Where the elements are now.
  public findPoints(anchors: readonly NamedAnchor[]): AnchorPoint[] {
    return anchors.map((anchor) => ({ at: this.#readPoint(anchor), name: anchor.name }));
  }

  // After a change of the page, the selector can find another element in the place of a deleted one.
  #findAnchored({ row, selector, tag }: Anchor): Element | null {
    const element = findElement(selector);

    if (element?.localName !== tag) {
      return null;
    }

    const found = readRow(element, selector);
    const isOtherRow = found?.lang === row?.lang && found?.text !== row?.text;

    return isOtherRow ? null : element;
  }

  // Under a dialog or scrolled away, the element is there and nobody sees it.
  #isSeen(element: Element, { x, y }: Point): boolean {
    return (
      element.contains(document.elementFromPoint(x, y)) ||
      getComputedStyle(element).pointerEvents === 'none'
    );
  }

  #readPoint(anchor: Anchor): AnchorPoint['at'] {
    const element = this.#findAnchored(anchor);
    const box = element?.getBoundingClientRect();

    // A page on a phone can hide what it has no room for.
    if (!element || !box || box.width === 0 || box.height === 0) {
      return null;
    }

    const { offset } = anchor;
    const point = { x: box.left + offset.x * box.width, y: box.top + offset.y * box.height };

    return { isSeen: this.#isSeen(element, point), point };
  }

  #start(): void {
    if (this.#untilEnd !== undefined) {
      return;
    }

    this.#untilEnd = new AbortController();

    const { signal } = this.#untilEnd;

    const sendSoon = (): void => {
      this.#sendSoon();
    };

    for (const type of LAYOUT_EVENTS) {
      globalThis.addEventListener(type, sendSoon, { capture: true, passive: true, signal });
    }

    // An image or a web font that comes late moves what stands below it. The `load` of an image reaches
    // the document, and never the window.
    document.addEventListener('load', sendSoon, { capture: true, signal });
    document.fonts.addEventListener('loadingdone', sendSoon, { signal });

    this.#mutations.observe(document, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });
  }

  #end(): void {
    this.#untilEnd?.abort();
    this.#untilEnd = undefined;
    this.#mutations.disconnect();
  }

  // One time for each frame, because one change of a page gives many events.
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

  #send(): void {
    const points = this.findPoints(this.#anchors);
    const text = JSON.stringify(points);

    if (text !== this.#sent) {
      this.#sent = text;
      this.#sendPoints(points);
    }
  }
}
