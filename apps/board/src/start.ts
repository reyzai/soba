import { opensInApp } from './opens-in-app.ts';

// The Mac app opens this address in the web view of the painter.
const isPainter = location.search === '?painter';

if (isPainter) {
  const { startPainter } = await import('./start-painter.ts');

  startPainter();
} else {
  // A browser that shows only the way into the app loads no code of the board, and so asks for no data.
  await (opensInApp(location) ? import('./show-open-in-soba.tsx') : import('./main.tsx'));
}
