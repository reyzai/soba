const DIALOG_PORTALS =
  '[data-slot=alert-dialog-portal], [data-slot=dialog-portal], [data-slot=sheet-portal]';

const OPEN_DIALOGS =
  '[data-slot=alert-dialog-content][data-open], [data-slot=dialog-content][data-open], [data-slot=sheet-content][data-open]';

const POPOVER_PORTALS = '[data-base-ui-portal]:has([data-slot=popover-content])';

/*
 * What stands over the board, from below. Each part is in the top layer of the browser, which knows no
 * `z-index`: there, the last one that opened stands above. So this list is the order. What a part opens
 * itself, such as the menu of a dialog, is in its portal and stands over it.
 */
const LAYERS = [
  // A page in the full view.
  '[data-card-name] [popover]:not([data-loading])',
  '[data-layer=full-view-header]',
  // Whom this person follows, and who asks them to.
  '[data-layer=live-notes]',
  // A thread, a new pin, the editor of a text and the list of the new texts.
  POPOVER_PORTALS,
  // The menus, the lists and the hints.
  '[data-base-ui-portal]:not(:has([data-slot=popover-content]))',
  DIALOG_PORTALS,
];

function findRank(layer: HTMLElement): number {
  return LAYERS.findLastIndex((selector) => layer.matches(selector));
}

function raiseLayer(layer: HTMLElement): void {
  if (layer.matches(':popover-open')) {
    layer.hidePopover();
  }

  layer.showPopover();
}

// A part that closes for a moment loses the focus in it, and the caret. Returns what gives both back.
function saveFocus(): () => void {
  const { activeElement: focused } = document;
  const selection = getSelection();
  const range = selection?.rangeCount === 1 ? selection.getRangeAt(0).cloneRange() : null;
  const isField = focused instanceof HTMLTextAreaElement || focused instanceof HTMLInputElement;
  const start = isField ? focused.selectionStart : null;
  const end = isField ? focused.selectionEnd : null;

  return () => {
    if (focused instanceof HTMLElement && document.activeElement !== focused) {
      focused.focus({ preventScroll: true });
    }

    if (isField && start !== null) {
      focused.setSelectionRange(start, end);
    } else if (range !== null && focused?.contains(range.commonAncestorContainer) === true) {
      selection?.setBaseAndExtent(
        range.startContainer,
        range.startOffset,
        range.endContainer,
        range.endOffset,
      );
    }
  };
}

// Opens a layer at its place in the order.
export function openLayer(layer: HTMLElement): void {
  const rank = findRank(layer);

  const higherLayers = [...document.querySelectorAll<HTMLElement>('[popover]')]
    .filter((other) => other.matches(':popover-open') && findRank(other) > rank)
    .toSorted((one, other) => findRank(one) - findRank(other));

  const restoreFocus = saveFocus();

  for (const next of [layer, ...higherLayers]) {
    raiseLayer(next);
  }

  restoreFocus();
}

// Base UI puts each popup into a portal at the end of the body. The portal gets no height, so the board
// around the popup stays free. The width gives the text of the popup its room.
function openPortal(portal: HTMLElement): void {
  Object.assign(portal.style, {
    background: 'none',
    border: '0',
    color: 'inherit',
    height: '0',
    inset: '0 auto auto 0',
    margin: '0',
    overflow: 'visible',
    padding: '0',
    position: 'fixed',
    width: '100%',
  });

  portal.popover = 'manual';
  openLayer(portal);
}

// Base UI tells an open popover about each press beside it, also about one in a menu or a dialog over it.
export function isOverPopovers(event: Event): boolean {
  const target = event instanceof FocusEvent ? event.relatedTarget : event.target;
  const portal = target instanceof Element && target.closest<HTMLElement>('body > [popover]');

  return portal instanceof HTMLElement && findRank(portal) > LAYERS.indexOf(POPOVER_PORTALS);
}

export function hasDialogLayer(): boolean {
  return document.querySelector(OPEN_DIALOGS) !== null;
}

// Everything beside the dialog, and beside each part that holds it.
function listUnderDialog(): readonly HTMLElement[] {
  const dialog = [...document.querySelectorAll(OPEN_DIALOGS)].at(-1);
  const under: HTMLElement[] = [];
  let part = dialog?.closest<HTMLElement>(DIALOG_PORTALS) ?? null;

  while (part !== null && part !== document.body) {
    for (const sibling of part.parentElement?.children ?? []) {
      if (sibling !== part && sibling instanceof HTMLElement) {
        under.push(sibling);
      }
    }

    part = part.parentElement;
  }

  return under;
}

// Keeps the order while the board opens and closes its popups. Under an open dialog, nothing takes a
// press, the focus or a key.
export function watchLayers(): () => void {
  let inertParts: readonly HTMLElement[] = [];

  function setInert(parts: readonly HTMLElement[]): void {
    for (const part of inertParts) {
      part.inert = false;
    }

    for (const part of parts) {
      part.inert = true;
    }

    inertParts = parts;
  }

  function update(observer: MutationObserver): void {
    for (const portal of document.querySelectorAll<HTMLElement>(
      'body > [data-base-ui-portal]:not([popover])',
    )) {
      openPortal(portal);
      observer.observe(portal, { attributeFilter: ['data-open'], childList: true, subtree: true });
    }

    setInert(listUnderDialog());
  }

  const observer = new MutationObserver(() => {
    update(observer);
  });

  observer.observe(document.body, { childList: true });
  update(observer);

  return (): void => {
    observer.disconnect();
    setInert([]);
  };
}
