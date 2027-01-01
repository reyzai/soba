import type { PageUse } from './page-use.ts';

import { RUNS_VARIABLE } from './code-map.ts';
import { readCanvases } from './page-rest.ts';

declare global {
  var sobaRuns: Set<string> | undefined;
}

// The properties that can change what a person sees. The size and the place of an element come from its box.
const SHOWN_PROPERTIES = [
  'accent-color',
  'appearance',
  'backdrop-filter',
  'background-attachment',
  'background-blend-mode',
  'background-clip',
  'background-color',
  'background-image',
  'background-origin',
  'background-position',
  'background-repeat',
  'background-size',
  'border-bottom-color',
  'border-bottom-left-radius',
  'border-bottom-right-radius',
  'border-bottom-style',
  'border-bottom-width',
  'border-collapse',
  'border-image',
  'border-left-color',
  'border-left-style',
  'border-left-width',
  'border-right-color',
  'border-right-style',
  'border-right-width',
  'border-top-color',
  'border-top-left-radius',
  'border-top-right-radius',
  'border-top-style',
  'border-top-width',
  'box-shadow',
  'caret-color',
  'clip-path',
  'color',
  'color-scheme',
  'column-rule',
  'cursor',
  'display',
  'fill',
  'fill-opacity',
  'filter',
  'font-family',
  'font-feature-settings',
  'font-size',
  'font-stretch',
  'font-style',
  'font-variant',
  'font-variation-settings',
  'font-weight',
  'image-rendering',
  'isolation',
  'letter-spacing',
  'line-height',
  'list-style',
  'mask',
  'mix-blend-mode',
  'object-fit',
  'object-position',
  'opacity',
  'outline',
  'outline-offset',
  'overflow',
  'paint-order',
  'scrollbar-color',
  'scrollbar-width',
  'stroke',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-opacity',
  'stroke-width',
  'text-align',
  'text-decoration',
  'text-indent',
  'text-overflow',
  'text-shadow',
  'text-transform',
  'transform',
  'vertical-align',
  'visibility',
  'white-space',
  'word-spacing',
  'writing-mode',
  'z-index',
];

const PSEUDO_ELEMENTS = ['::before', '::after'];
const PSEUDO_PROPERTIES = ['content', 'height', 'inset', 'margin', 'padding', 'position', 'width'];

// Smaller steps are an error of the browser when it adds up sizes.
const STEPS_PER_PIXEL = 8;

const BYTE_LENGTH = 2;
const HEX = 16;

function readStyle(element: Element): string {
  const style = getComputedStyle(element);

  const pseudos = PSEUDO_ELEMENTS.flatMap((name) => {
    const pseudo = getComputedStyle(element, name);

    return pseudo.content === 'none' || pseudo.content === 'normal'
      ? []
      : [...PSEUDO_PROPERTIES, ...SHOWN_PROPERTIES].map((property) =>
          pseudo.getPropertyValue(property),
        );
  });

  return [...SHOWN_PROPERTIES.map((name) => style.getPropertyValue(name)), ...pseudos].join(';');
}

function readElement(element: Element): string {
  const { height, width, x, y } = element.getBoundingClientRect();

  const box = [x, y, width, height].map((value) => Math.round(value * STEPS_PER_PIXEL)).join(' ');

  const attributes = [...element.attributes].flatMap(({ name, value }) =>
    name === 'class' || name === 'style' ? [] : [`${name}=${value}`],
  );

  const texts = [...element.childNodes].flatMap((node) =>
    node instanceof Text ? [node.data] : [],
  );

  const value =
    element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement
      ? element.value
      : '';

  return JSON.stringify([element.localName, box, attributes, texts, value, readStyle(element)]);
}

function hasShadow(elements: readonly Element[]): boolean {
  return elements.some(
    ({ localName, shadowRoot }) => shadowRoot !== null || localName.includes('-'),
  );
}

// An element that shows something which no property tells.
const UNREADABLE = 'iframe, object, embed, video, audio[controls]';

// Null for a page with a part that nobody can read.
async function readPrint(elements: readonly Element[]): Promise<string | null> {
  if (hasShadow(elements) || elements.some((element) => element.matches(UNREADABLE))) {
    return null;
  }

  const canvases = readCanvases();

  // A canvas with a part of another origin, or out of view, has no content to compare.
  if (canvases === '' && elements.some((element) => element instanceof HTMLCanvasElement)) {
    return null;
  }

  const text = [...elements.map((element) => readElement(element)), canvases].join('\n');
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));

  return [...new Uint8Array(bytes)]
    .map((byte) => byte.toString(HEX).padStart(BYTE_LENGTH, '0'))
    .join('');
}

// The library that draws the page leaves a frame of its own in it, and Storybook has hidden parts for its errors.
function listShownElements(): readonly Element[] {
  return [document.body, ...document.body.querySelectorAll('*')].filter(
    (element) =>
      element.closest('[data-snapdom-internal]') === null &&
      !['SCRIPT', 'STYLE'].includes(element.tagName) &&
      element.checkVisibility(),
  );
}

// `isStory` is false for a page that no longer shows its story as the code has it.
export async function readPageUse(isStory: boolean): Promise<PageUse> {
  const classes = new Set<string>();

  for (const { classList } of document.querySelectorAll('[class]')) {
    for (const name of classList) {
      classes.add(name);
    }
  }

  return {
    classes: [...classes],
    functions: [...(globalThis[RUNS_VARIABLE] ?? [])],
    print: isStory ? await readPrint(listShownElements()) : null,
    scripts: [...document.querySelectorAll('script[type="module"][src]')].flatMap(
      (script) => script.getAttribute('src') ?? [],
    ),
    view: [
      innerWidth,
      innerHeight,
      devicePixelRatio,
      new URLSearchParams(location.search).get('globals'),
    ].join(' '),
  };
}
