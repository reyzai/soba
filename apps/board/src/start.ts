import { opensInApp } from './opens-in-app.ts';

// A browser that shows only the way into the app loads no code of the board, and so asks for no data.
await (opensInApp(location) ? import('./show-open-in-soba.tsx') : import('./main.tsx'));
