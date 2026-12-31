import { viteFinal } from '@soba/bridge/preset';
import { readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env } from 'node:process';
import { build } from 'vite';

/*
 * Stands in for Storybook with real pages. Each `*.stories.js` of the app is one page, and its `show` answers the HTML
 * of it. The page sends the two messages of the bridge that a comparison waits for.
 */
const MAIN = `
const stories = import.meta.glob('./*.stories.js');
const { port1, port2 } = new MessageChannel();

parent.postMessage('page-opened', location.origin.replace('pages.', ''), [port2]);

const { show } = await stories['./' + new URLSearchParams(location.search).get('id') + '.stories.js']();

document.body.innerHTML = show();
port1.postMessage({ error: null, type: 'load-end' });
`;

const app = process.cwd();
const output = env['SBCONFIG_OUTPUT_DIR'] ?? '';
const files = await readdir(app);

const ids = files
  .filter((file) => file.endsWith('.stories.js'))
  .map((file) => path.basename(file, '.stories.js'));

await Promise.all([
  writeFile(path.join(app, 'main.js'), MAIN),
  writeFile(
    path.join(app, 'iframe.html'),
    '<!doctype html><body></body><script type="module" src="./main.js"></script>',
  ),
]);

await build(
  viteFinal({
    base: './',
    build: {
      emptyOutDir: false,
      outDir: output,
      rolldownOptions: { input: path.join(app, 'iframe.html') },
      target: 'esnext',
    },
    configFile: false,
    logLevel: 'silent',
    root: app,
  }),
);

const stories = ids.map((id) => ({
  id,
  importPath: `./${id}.stories.js`,
  name: 'Full',
  tags: [],
  title: id,
  type: 'story',
}));

const entries = Object.fromEntries(stories.map((story) => [story.id, story]));

await writeFile(path.join(output, 'index.json'), JSON.stringify({ entries }));
