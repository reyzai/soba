import type { MarkedPiece, MessageEdit, ShownMessage } from './marks.ts';
import type { MessageAddress } from './message-texts.ts';

import { hasMarks, readMarks } from './marks.ts';

// The attributes that hold a text for a person.
const TEXT_ATTRIBUTES = [
  'alt',
  'aria-description',
  'aria-label',
  'aria-placeholder',
  'aria-roledescription',
  'aria-valuetext',
  'content',
  'label',
  'placeholder',
  'title',
  'value',
];

const MARKED_NODES = NodeFilter.SHOW_ELEMENT + NodeFilter.SHOW_TEXT;

interface MarkedText {
  // The text as the page wrote it.
  readonly marked: string;
  readonly pieces: readonly MarkedPiece[];
}

type Labels = Map<string, MarkedText>;

// Takes the mark away from each text of a page, remembers the message of the text, and shows its new
// text. The observer runs before the browser paints, and before each observer that starts later.
export class MarkedTexts {
  readonly #labels = new WeakMap<Element, Labels>();
  readonly #texts = new WeakMap<Node, MarkedText>();
  #edits: readonly MessageEdit[] = [];
  #page: Document | undefined;

  readonly #observer = new MutationObserver((records) => {
    this.#readRecords(records);
  });

  public watch(page: Document): void {
    this.#page = page;
    this.#readTree(page.documentElement);

    this.#observer.observe(page.documentElement, {
      attributeFilter: TEXT_ATTRIBUTES,
      characterData: true,
      childList: true,
      subtree: true,
    });
  }

  public stop(): void {
    this.#observer.disconnect();
  }

  // Shows the new texts in place of the ones that the messages wrote, and brings back every other one.
  public showEdits(edits: readonly MessageEdit[]): void {
    this.#edits = edits;

    if (this.#page !== undefined) {
      this.#readRecords(this.#observer.takeRecords());
      this.#writeTree(this.#page.documentElement);
      this.#observer.takeRecords();
    }
  }

  // Another text than the one of the code.
  public get hasEdits(): boolean {
    return this.#edits.length > 0;
  }

  public readPieces(node: Node): readonly MarkedPiece[] {
    return this.#texts.get(node)?.pieces ?? [];
  }

  // The messages of the texts right in the element, and of its labels.
  public findMessages(element: Element): readonly ShownMessage[] {
    return [
      ...[...element.childNodes].flatMap((node) => this.#listMessages(this.readPieces(node))),
      ...this.findLabels(element),
    ];
  }

  public findLabels(element: Element): readonly ShownMessage[] {
    const labels = [...(this.#labels.get(element)?.values() ?? [])];

    return labels.flatMap(({ pieces }) => this.#listMessages(pieces));
  }

  // The messages of all texts and labels of the page, each one once.
  public listAddresses(): readonly MessageAddress[] {
    const addresses = new Map<string, MessageAddress>();

    for (const node of this.#page === undefined ? [] : this.#walk(this.#page.documentElement)) {
      const messages =
        node instanceof Element ? this.findLabels(node) : this.#listMessages(this.readPieces(node));

      for (const { catalog, key } of messages) {
        addresses.set(JSON.stringify([catalog, key]), { catalog, key });
      }
    }

    return [...addresses.values()];
  }

  #listMessages(pieces: readonly MarkedPiece[]): ShownMessage[] {
    return pieces.flatMap(({ message }) => message ?? []);
  }

  #readRecords(records: readonly MutationRecord[]): void {
    for (const { addedNodes, attributeName, target, type } of records) {
      if (type === 'characterData') {
        this.#readText(target);
      } else if (attributeName !== null && target instanceof Element) {
        this.#readAttribute(target, attributeName);
      }

      for (const node of addedNodes) {
        this.#readTree(node);
      }
    }

    // The records of these changes would take the messages away again.
    this.#observer.takeRecords();
  }

  *#walk(root: Node): Generator<Node> {
    const walker = document.createTreeWalker(root, MARKED_NODES);

    for (let node: Node | null = root; node !== null; node = walker.nextNode()) {
      yield node;
    }
  }

  #readTree(root: Node): void {
    for (const node of this.#walk(root)) {
      if (node instanceof Element) {
        for (const name of TEXT_ATTRIBUTES) {
          this.#readAttribute(node, name);
        }
      } else {
        this.#readText(node);
      }
    }
  }

  #writeTree(root: Node): void {
    for (const node of this.#walk(root)) {
      if (node instanceof Element) {
        for (const [name, { marked, pieces }] of this.#labels.get(node) ?? []) {
          this.#writeLabel(node, name, { marked, shown: this.#writePieces(pieces) });
        }
      } else {
        const text = this.#texts.get(node);

        if (text !== undefined) {
          this.#writeText(node, text.marked);
        }
      }
    }
  }

  // Two records can tell of one change, such as a new element that gets a label at once. The second one finds the
  // text without its mark, and the message stays.
  #readText(node: Node): void {
    const text = node.nodeValue ?? '';

    if (hasMarks(text)) {
      this.#writeText(node, text);
    } else if (text !== this.#writePieces(this.readPieces(node))) {
      this.#texts.delete(node);
    }
  }

  #writeText(node: Node, marked: string): void {
    const pieces = readMarks(marked, this.#edits);
    const text = this.#writePieces(pieces);

    this.#texts.set(node, { marked, pieces });

    // A text that changes takes the selection of the person away.
    if (node.nodeValue !== text) {
      node.nodeValue = text;
    }
  }

  #readAttribute(element: Element, name: string): void {
    const text = element.getAttribute(name) ?? '';

    if (hasMarks(text)) {
      this.#writeLabel(element, name, { marked: text, shown: text });
    } else if (text !== this.#writePieces(this.#labels.get(element)?.get(name)?.pieces ?? [])) {
      this.#labels.get(element)?.delete(name);
    }

    // A field that got its value from a script does not follow its attribute.
    if (name === 'value' && element instanceof HTMLInputElement && hasMarks(element.value)) {
      this.#writeLabel(element, name, { marked: element.value, shown: element.value });
    }
  }

  #writeLabel(
    element: Element,
    name: string,
    { marked, shown }: { readonly marked: string; readonly shown: string },
  ): void {
    const pieces = readMarks(marked, this.#edits);
    const text = this.#writePieces(pieces);
    const labels = this.#labels.get(element) ?? new Map<string, MarkedText>();

    labels.set(name, { marked, pieces });
    this.#labels.set(element, labels);

    if (element.getAttribute(name) === shown) {
      element.setAttribute(name, text);
    }

    // The text of a person in the field stays.
    if (name === 'value' && element instanceof HTMLInputElement && element.value === shown) {
      element.value = text;
    }
  }

  #writePieces(pieces: readonly MarkedPiece[]): string {
    return pieces.map(({ text }) => text).join('');
  }
}
