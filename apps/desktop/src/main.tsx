import { createRoot } from 'react-dom/client';

import { readStart } from './shell.ts';
import { StartPage } from './start-page.tsx';

const root = document.querySelector('#root');
const start = await readStart();

if (root !== null) {
  createRoot(root).render(<StartPage start={start} />);
}
