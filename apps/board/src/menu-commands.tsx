import { useSidebar } from '@soba/ui/components/ui/sidebar';

import { useBoard } from './board-context.ts';
import { switchCommentList } from './open-comment-list.ts';
import { showDialog, showSettingsPane } from './open-dialog.ts';
import { useMenuCommand } from './use-menu-command.ts';
import { useScreenSize } from './use-screen-size.ts';

// Runs the items of the menu bar of the Mac app that need no other part of the board.
export function MenuCommands(): null {
  const { hasComments } = useBoard();
  const { switchSidebar } = useSidebar();
  const { pickPreset, switchFullHeight } = useScreenSize();

  useMenuCommand('sidebar', switchSidebar);

  useMenuCommand('settings', () => {
    showDialog('settings');
  });

  useMenuCommand('shortcuts', () => {
    showSettingsPane('shortcuts');
  });

  useMenuCommand('comments', () => {
    if (hasComments) {
      switchCommentList();
    }
  });

  useMenuCommand('full-height', switchFullHeight);
  useMenuCommand('size', pickPreset);

  return null;
}
