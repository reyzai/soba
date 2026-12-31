import { CODE_MAP, CODE_MAP_FILE } from '@soba/bridge/code-map';
import { viteFinal } from '@soba/bridge/preset';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { BuiltCode, canChange } from './page-code.ts';

type Files = Readonly<Record<string, string>>;

// Two pages that share a button and a style sheet. The story of each page returns the classes of its page.
const PROJECT = {
  'button.js':
    "import { SIZES } from './sizes.js';\nexport const Button = () => 'button ' + SIZES.small;",
  'cart.js':
    "import { Button } from './index.js';\nexport function Cart() { return 'cart ' + Button(); }",
  'cart.stories.js': "import { Cart } from './cart.js';\nexport const show = () => Cart();",
  'help.js':
    "export function Help({ isOpen }) { return isOpen ? Answer() : 'help'; }\nfunction Answer() { return 'answer'; }",
  'help.stories.js':
    "import { Help } from './help.js';\nexport const show = () => Help({ isOpen: false });",
  'index.js': "export * from './button.js';\nexport * from './help.js';",
  'main.js':
    "import './style.css';\nexport const stories = { cart: () => import('./cart.stories.js'), help: () => import('./help.stories.js') };",
  'node_modules/dates/index.js': "export const format = () => 'today';",
  'node_modules/dates/package.json': '{ "name": "dates", "type": "module", "main": "index.js" }',
  'sizes.js': "export const SIZES = { small: 'small' };",
  'style.css':
    ':root { --red: #f00; --blue: #00f; }\n.cart { color: var(--red); }\n.help { color: var(--blue); }',
} satisfies Files;

const PAGES = ['cart', 'help'] as const;

let folder: string;

beforeEach(async () => {
  // The bundler gives each file its real path.
  const parent = await realpath(tmpdir());

  folder = await mkdtemp(path.join(parent, 'soba-page-code-'));
});

afterEach(async () => {
  vi.unstubAllEnvs();
  globalThis.sobaRuns = undefined;
  await rm(folder, { force: true, recursive: true });
});

async function buildProject(name: string, files: Files): Promise<string> {
  const root = path.join(folder, name);
  const output = path.join(root, 'dist');

  await Promise.all(
    Object.entries(files).map(async ([file, content]) => {
      const source = path.join(root, file);

      await mkdir(path.dirname(source), { recursive: true });
      await writeFile(source, content);
    }),
  );

  vi.stubEnv('SBCONFIG_OUTPUT_DIR', output);

  await build(
    viteFinal({
      build: {
        lib: { entry: path.join(root, 'main.js'), fileName: 'main', formats: ['es'] },
        outDir: output,
      },
      configFile: false,
      logLevel: 'silent',
      root,
    }),
  );

  return output;
}

async function readCode(output: string): Promise<BuiltCode> {
  const content = await readFile(path.join(output, CODE_MAP_FILE), 'utf-8');

  return new BuiltCode(CODE_MAP.parse(JSON.parse(content)));
}

const LOAD_STORY = z.custom<() => Promise<{ readonly show: () => string }>>();
const STORY_LOADS = z.record(z.string(), LOAD_STORY);
const STORIES = z.object({ stories: STORY_LOADS });

declare global {
  var sobaRuns: Set<number> | undefined;
}

async function readStories(output: string): Promise<z.infer<typeof STORIES>> {
  const { href } = pathToFileURL(path.join(output, 'main.mjs'));

  return STORIES.parse(await import(href));
}

// Answers the pages that the change can touch.
async function findTouchedPages(change: Files): Promise<string[]> {
  const output = await buildProject('before', PROJECT);
  const before = await readCode(output);

  const { stories } = await readStories(output);

  const uses = await Promise.all(
    PAGES.map(async (page) => {
      const { show } = (await stories[page]?.()) ?? {};
      const runs = new Set<number>();

      globalThis.sobaRuns = runs;

      const classes = show?.().split(' ') ?? [];

      return {
        page,
        use: {
          classes,
          functions: before.listFunctionNames([...runs]),
          storyFile: `${page}.stories.js`,
        },
      };
    }),
  );

  const now = await readCode(await buildProject('now', { ...PROJECT, ...change }));

  return uses.filter(({ use }) => canChange(use, before, now)).map(({ page }) => page);
}

it.each<[string, Files, string[]]>([
  ['the same code', {}, []],
  [
    'the component of a page',
    { 'cart.js': PROJECT['cart.js'].replace('cart ', 'cart new ') },
    ['cart'],
  ],
  [
    'a value that a component of the page uses',
    { 'sizes.js': "export const SIZES = { small: 'tiny' };" },
    ['cart'],
  ],
  [
    'a component that did not run',
    { 'help.js': PROJECT['help.js'].replace("'answer'", "'other'") },
    [],
  ],
  [
    'a new statement above the others',
    { 'help.js': `const LIMIT = 2;\n${PROJECT['help.js']}` },
    [],
  ],
  ['a story', { 'help.stories.js': PROJECT['help.stories.js'].replace('false', 'true') }, ['help']],
  ['a style rule', { 'style.css': PROJECT['style.css'].replace('var(--blue)', 'green') }, ['help']],
  [
    'a variable of the style sheet',
    { 'style.css': PROJECT['style.css'].replace('#f00', '#e00') },
    ['cart'],
  ],
  [
    'a rule for every page',
    { 'style.css': `${PROJECT['style.css']}\nbody { margin: 0; }` },
    ['cart', 'help'],
  ],
  [
    'a statement with an effect',
    { 'button.js': `${PROJECT['button.js']}\nglobalThis.isReady = true;` },
    ['cart', 'help'],
  ],
  [
    'a package that one page uses',
    {
      'cart.js': `import { format } from 'dates';\n${PROJECT['cart.js'].replace("'cart '", "'cart ' + format() + ' '")}`,
    },
    ['cart'],
  ],
])('finds the pages that a change of %s can touch', async (_change, files, pages) => {
  expect(await findTouchedPages(files)).toStrictEqual(pages);
});
