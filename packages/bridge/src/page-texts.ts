import type { Point } from './fit-page.ts';
import type { ShownMessage } from './mark-message.ts';
import type { MarkedTexts } from './marked-texts.ts';
import type { FoundText } from './messages.ts';

interface PlacedText {
  readonly message: ShownMessage;
  readonly readBoxes: () => readonly DOMRect[];
}

// Finds which text of the page a person points at.
export class PageTexts {
  readonly #marked: MarkedTexts;
  #found: PlacedText | undefined;

  public constructor(marked: MarkedTexts) {
    this.#marked = marked;
  }

  // Nothing at a point without a text of a message, such as the name of a person.
  public findText(point: Point): FoundText | null {
    const element = document.elementFromPoint(point.x, point.y);
    const target = element?.closest('svg')?.parentElement ?? element;

    this.#found = target === null ? undefined : this.#findPlace(target, point);

    return this.readFound();
  }

  // The text of the last `findText`, where it is now.
  public readFound(): FoundText | null {
    if (this.#found === undefined) {
      return null;
    }

    const { message, readBoxes } = this.#found;
    const { catalog, key, segments } = message;
    const boxes = readBoxes();

    return boxes.length === 0
      ? null
      : { box: this.#toBox(boxes), catalog, key, segments: [...segments] };
  }

  #findPlace(element: Element, point: Point): PlacedText | undefined {
    const texts = this.#listTexts([...element.childNodes]);

    const own = [
      ...texts,
      ...this.#marked.findLabels(element).map((message) => ({
        message,
        readBoxes: (): DOMRect[] => [element.getBoundingClientRect()],
      })),
    ];

    const pressed = texts.find(({ readBoxes }) =>
      readBoxes().some((box) => this.#isInBox(box, point)),
    );

    const place = pressed ?? own[0] ?? this.#findOnlyText(element);

    return place === undefined ? undefined : this.#joinParts(place, element);
  }

  // The tags of a message cut it into parts, and each one stands in a node of its own. The nearest element
  // with all of them holds one showing of the message.
  #joinParts({ message, readBoxes }: PlacedText, element: Element): PlacedText {
    const { segments } = message;

    for (
      let scope: Element | null = segments.length === 1 ? null : element;
      scope !== null;
      scope = scope.parentElement
    ) {
      const parts = this.#listTexts(this.#listTextNodes(scope)).filter(
        (part) => part.message.segments === segments,
      );

      if (new Set(parts.map((part) => part.message.index)).size === segments.length) {
        return { message, readBoxes: () => parts.flatMap((part) => part.readBoxes()) };
      }
    }

    return { message, readBoxes };
  }

  // The padding of a button belongs to the button, and its text stands in an element inside.
  #findOnlyText(element: Element): PlacedText | undefined {
    const texts = this.#listTexts(this.#listTextNodes(element));

    return texts.length === 1 ? texts[0] : undefined;
  }

  #listTexts(nodes: readonly Node[]): PlacedText[] {
    return nodes.flatMap((node) =>
      this.#marked
        .readPieces(node)
        .flatMap(({ message }, index) =>
          message === null
            ? []
            : [{ message, readBoxes: (): DOMRect[] => this.#readBoxes(node, index) }],
        ),
    );
  }

  // A text over two lines has a box for each one.
  #readBoxes(node: Node, index: number): DOMRect[] {
    const pieces = this.#marked.readPieces(node);
    const start = pieces.slice(0, index).reduce((sum, { text }) => sum + text.length, 0);
    const range = document.createRange();

    range.setStart(node, start);
    range.setEnd(node, start + (pieces[index]?.text.length ?? 0));

    return [...range.getClientRects()];
  }

  #isInBox({ bottom, left, right, top }: DOMRect, { x, y }: Point): boolean {
    return x >= left && x <= right && y >= top && y <= bottom;
  }

  #toBox(boxes: readonly DOMRect[]): FoundText['box'] {
    const left = Math.min(...boxes.map((box) => box.left));
    const top = Math.min(...boxes.map((box) => box.top));

    return {
      height: Math.max(...boxes.map((box) => box.bottom)) - top,
      width: Math.max(...boxes.map((box) => box.right)) - left,
      x: left,
      y: top,
    };
  }

  #listTextNodes(element: Element): Node[] {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const nodes: Node[] = [];

    while (walker.nextNode() !== null) {
      nodes.push(walker.currentNode);
    }

    return nodes;
  }
}
