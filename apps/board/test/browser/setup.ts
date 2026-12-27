import { afterEach } from 'vitest';

import boardStyles from '#src/app.css?inline';
import { resetSidebarWidth } from '#src/sidebar-width.ts';

const styleElement = document.createElement('style');

styleElement.textContent = boardStyles;
document.head.append(styleElement);

// The board keeps the width of its sidebar between visits, and the address keeps the open flow.
afterEach(() => {
  resetSidebarWidth();
  localStorage.clear();
  location.hash = '';
});
