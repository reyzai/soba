import { closeOpenPin } from './open-comment.ts';
import { closeDialog, hasOpenDialog } from './open-dialog.ts';

// A press outside a popover closes it, and so does Escape. The store of the pins does not know this in
// time: a thread that a teammate deleted has no popover any more.
export function hasOpenPopover(): boolean {
  return document.querySelector('[data-slot=popover-content][data-open]') !== null;
}

function hasQuestion(): boolean {
  return document.querySelector('[data-slot=alert-dialog-content][data-open]') !== null;
}

// Returns whether something was open over the canvas.
export function closeTopPopup(): boolean {
  // A question stands over the other dialogs, and only its own buttons and keys answer it.
  if (hasQuestion()) {
    return true;
  }

  if (hasOpenDialog()) {
    closeDialog();

    return true;
  }

  if (hasOpenPopover()) {
    closeOpenPin();

    return true;
  }

  return false;
}
