import type { CanvasAction } from '@soba/bridge';

import type { Camera } from './use-camera.ts';
import type { CanvasMode } from './use-canvas-mode.ts';
import type { FullView } from './use-full-view.ts';
import type { Slides } from './use-slides.ts';

import { useBoard } from './board-context.ts';
import { switchCommentList } from './open-comment-list.ts';
import { showDialog } from './open-dialog.ts';
import { focusOpenPage } from './open-page.ts';
import { closeTopPopup } from './open-popover.ts';
import { room } from './room.ts';
import { useCanvasInput } from './use-canvas-input.ts';
import { useFollowEnd } from './use-follow-end.ts';
import { useMenuCommand } from './use-menu-command.ts';
import { useScreenExit } from './use-screen-exit.ts';
import { useScreenSize } from './use-screen-size.ts';
import { useZoom } from './use-zoom.ts';

// The change of the zoom by one press on a button or a key.
const ZOOM_STEP = 1.5;

interface CanvasActionsOptions {
  readonly changeMode: (mode: CanvasMode) => void;
  readonly fitAll: Camera['fitAll'];
  readonly fullView: FullView;
  readonly mode: CanvasMode;
  readonly onBack: () => void;
  readonly setIsHandHeld: (isHeld: boolean) => void;
  readonly slides: Slides;
  readonly startComment: () => void;
  readonly startText: () => void;
}

// Runs what a key, a button of the toolbar or a page asks for.
export function useCanvasActions(options: CanvasActionsOptions): (action: CanvasAction) => void {
  const { changeMode, fitAll, fullView, mode, onBack, setIsHandHeld } = options;
  const { slides, startComment, startText } = options;
  const { enterFullView, exitFullView, isOn } = fullView;
  const { hasComments } = useBoard();
  const { switchFullHeight } = useScreenSize();
  const { changeZoom, changeZoomByWheel, resetZoom } = useZoom();

  const actions: Readonly<Record<CanvasAction, (wasFollowing: boolean) => void>> = {
    comment: startComment,
    comments: switchCommentList,
    'fit-all': fitAll,
    'full-screen': () => {
      if (isOn) {
        exitFullView();
      } else {
        enterFullView();
      }
    },
    'full-height': switchFullHeight,
    hand: () => {
      changeMode('hand');
    },
    'hold-hand': () => {
      setIsHandHeld(true);
    },
    interact: () => {
      changeMode('interact');
    },
    leave: (wasFollowing) => {
      // A follower has the mode of the person whom they follow.
      const isOwnComment = mode === 'comment' && !wasFollowing;

      if (mode === 'comment' || !isOn) {
        changeMode('hand');
      }

      if (isOwnComment) {
        focusOpenPage();
      } else {
        exitFullView();
      }
    },
    'next-state': slides.showNext,
    'previous-state': slides.showPrevious,
    'release-hand': () => {
      setIsHandHeld(false);
    },
    search: () => {
      // A result of the search is a place on the canvas.
      exitFullView();
      showDialog('search');
    },
    text: startText,
    'zoom-in': () => {
      changeZoom(ZOOM_STEP);
    },
    'zoom-out': () => {
      changeZoom(1 / ZOOM_STEP);
    },
    'zoom-reset': resetZoom,
  };

  // A page keeps a key of the canvas from its own input, so the follow ends here too.
  function runAction(action: CanvasAction): void {
    const wasFollowing = room.state.followedId !== null;

    room.stopFollow();
    actions[action](wasFollowing);
  }

  useMenuCommand('present', fullView.startPresentation);

  useMenuCommand('search', () => {
    runAction('search');
  });

  useCanvasInput({
    hasComments,
    hasFullView: isOn,
    mode,
    onAction: runAction,
    onBack,
    onZoom: changeZoomByWheel,
  });

  // After the keys of the canvas: an action first reads whether this person follows somebody.
  useFollowEnd();

  // One Escape does one step here too, and the page then still fills the window.
  useScreenExit(() => {
    if (!closeTopPopup()) {
      runAction('leave');
    }
  });

  return runAction;
}
