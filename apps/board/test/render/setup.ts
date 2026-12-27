import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach } from 'vitest';

import { closeCommentList } from '#src/open-comment-list.ts';
import { closeOpenPin, dropNewPin } from '#src/open-comment.ts';
import { closeDialog, showSettingsPane } from '#src/open-dialog.ts';
import { connectPages } from '#src/page-messages.ts';
import { watchSessionEnd } from '#src/session-renewal.ts';
import { watchSettings } from '#src/settings.ts';
import { resetSidebarWidth } from '#src/sidebar-width.ts';

import { dropThreadDrafts, server } from './board-server.ts';
import { installLayout, installPopover, installPressWindow } from './browser-layout.ts';
import { setBrowserScreen } from './browser-screen.ts';

// React Flow lays the canvas out on real timers, which takes long on a loaded machine. The value stays
// below the time of a test, so a wait that fails still prints the page.
configure({ asyncUtilTimeout: 4000 });

installLayout();
installPopover();
installPressWindow();
setBrowserScreen(null);
connectPages();
watchSettings();
watchSessionEnd();

afterEach(() => {
  cleanup();
  // The settings keep the pane that a person saw last.
  showSettingsPane('appearance');
  closeDialog();
  closeCommentList();
  closeOpenPin();
  dropNewPin();
  dropThreadDrafts();
  server.resetHandlers();
  location.hash = '';
  resetSidebarWidth();
  localStorage.clear();
  globalThis.dispatchEvent(new StorageEvent('storage', { key: 'soba-settings' }));
});

afterAll(() => {
  server.close();
});
