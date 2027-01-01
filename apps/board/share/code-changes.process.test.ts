import { CODE_MAP, CODE_MAP_FILE } from '@soba/bridge/code-map';
import { viteFinal } from '@soba/bridge/preset';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { z } from 'zod';

import type { PageUse } from './code-changes.ts';
import type { ComparedBuild } from './compare/compared-build.ts';

import { findCodeChanges } from './code-changes.ts';
import { toBuiltCode } from './compare/compared-build.ts';

type Files = Readonly<Record<string, string>>;

// Two pages that share a button and a style sheet. The story of each page returns the classes of its page.
const PROJECT = {
  'button.js':
    "import { SIZES } from './sizes.js';\nexport const Button = () => 'button ' + SIZES.small;",
  'cart.js':
    "import { Button } from './index.js';\nimport { texts } from './texts.js';\nexport function Cart() { return 'cart ' + Button() + texts.buy(); }",
  'cart.stories.js':
    "import { Cart } from './cart.js';\nimport address from './style.css?url';\nimport { add } from 'shared';\nexport const show = () => Cart() + add(address.length, '').slice(0, 0);",
  'help.js':
    "export function Help({ isOpen }) { return isOpen ? Answer() : 'help'; }\nfunction Answer() { return 'answer'; }",
  'help.stories.js':
    "import { Help } from './help.js';\nexport const show = () => Help({ isOpen: false });",
  'index.js': "export * from './button.js';\nexport * from './help.js';",
  'main.js':
    "import './style.css';\nimport 'virtual:addons.js';\nexport const stories = { cart: () => import('./cart.stories.js'), help: () => import('./help.stories.js') };",
  'node_modules/dates/index.js': "export const format = () => 'today';",
  'node_modules/dates/package.json': '{ "name": "dates", "type": "module", "main": "index.js" }',
  'sizes.js': "export const SIZES = { small: 'small' };",
  'style.css':
    ':root { --red: #f00; --blue: #00f; }\n.cart { color: var(--red); }\n.help { color: var(--blue); }',
  'texts.js': "export * as texts from './texts/index.js';",
  'texts/buy.js':
    "import { mark } from '../mark.js';\nconst buy = () => '';\nconst marked = mark(buy);\nexport { marked as buy };",
  'texts/index.js': "export * from './buy.js';\nexport * from './leave.js';",
  'texts/leave.js':
    "import { mark } from '../mark.js';\nconst leave = () => 'leave';\nconst marked = mark(leave);\nexport { marked as leave };",
  'mark.js': 'export const mark = (text) => () => text();',
} satisfies Files;

// A package outside of the project, such as the addon of Soba in the cache of a package manager.
const SHARED_PACKAGE = 'tools/node_modules/shared/index.js';

const ADDON_LIST = 'virtual:addons.js';

const PAGES = ['cart', 'help'] as const;

let folder: string;

beforeEach(async () => {
  // The bundler gives each file its real path.
  const parent = await realpath(tmpdir());

  folder = await mkdtemp(path.join(parent, 'soba-code-changes-'));
});

afterEach(async () => {
  vi.unstubAllEnvs();
  globalThis.sobaRuns = undefined;
  await rm(folder, { force: true, recursive: true });
});

async function writeFiles(root: string, files: Files): Promise<void> {
  await Promise.all(
    Object.entries(files).map(async ([file, content]) => {
      const source = path.join(root, file);

      await mkdir(path.dirname(source), { recursive: true });
      await writeFile(source, content);
    }),
  );
}

async function buildProject(name: string, files: Files): Promise<string> {
  const root = path.join(folder, name);
  const output = path.join(root, 'dist');

  await writeFiles(root, files);
  await writeFiles(folder, { [SHARED_PACKAGE]: 'export const add = (one, other) => one + other;' });

  vi.stubEnv('SBCONFIG_OUTPUT_DIR', output);

  await build(
    viteFinal({
      build: {
        lib: { entry: path.join(root, 'main.js'), fileName: 'main', formats: ['es'] },
        outDir: output,
      },
      configFile: false,
      logLevel: 'silent',
      plugins: [
        {
          // Storybook makes such a module, with names from the path of the project.
          load: (id): string | null =>
            id === `\0${ADDON_LIST}`
              ? `import * as addon_${String(root.length)}00 from '${path.join(folder, SHARED_PACKAGE)}';\nglobalThis.addons = [addon_${String(root.length)}00];`
              : null,
          name: 'addon-list',
          resolveId: (id): string | null => (id === ADDON_LIST ? `\0${id}` : null),
        },
      ],
      resolve: { alias: { shared: path.join(folder, SHARED_PACKAGE) } },
      root,
    }),
  );

  return output;
}

async function readBuild(output: string, pages: readonly string[] = PAGES): Promise<ComparedBuild> {
  const content = await readFile(path.join(output, CODE_MAP_FILE), 'utf-8');
  const storyFiles = new Map(pages.map((page) => [page, `${page}.stories.js`]));

  return {
    code: toBuiltCode(CODE_MAP.parse(JSON.parse(content)), new Set(storyFiles.values())),
    folder: output,
    name: output,
    storyFiles,
  };
}

const LOAD_STORY = z.custom<() => Promise<{ readonly show: () => string }>>();
const STORY_LOADS = z.record(z.string(), LOAD_STORY);
const STORIES = z.object({ stories: STORY_LOADS });

declare global {
  var sobaRuns: Set<string> | undefined;
}

async function readStories(output: string): Promise<z.infer<typeof STORIES>> {
  const { href } = pathToFileURL(path.join(output, 'main.mjs'));

  return STORIES.parse(await import(href));
}

// What each page used while it showed.
async function readUses(
  output: string,
  pages: readonly string[] = PAGES,
): Promise<ReadonlyMap<string, PageUse>> {
  const { stories } = await readStories(output);

  const uses = await Promise.all(
    pages.map(async (page) => {
      const { show } = (await stories[page]?.()) ?? {};
      const functions = new Set<string>();

      globalThis.sobaRuns = functions;

      return [page, { classes: new Set(show?.().split(' ')), functions }] as const;
    }),
  );

  return new Map(uses);
}

// Answers the pages that the change can touch, once somebody saw them all and before that.
async function findTouchedPages(
  change: Files,
  project: Files = PROJECT,
): Promise<{ seen: string[]; unseen: string[] }> {
  const output = await buildProject('before', project);
  const before = await readBuild(output);
  const now = await readBuild(await buildProject('commits/now', { ...project, ...change }));
  const seen = findCodeChanges({ before, now }, await readUses(output));
  const unseen = findCodeChanges({ before, now }, new Map());

  return { seen: [...seen.changedIds].toSorted(), unseen: [...unseen.changedIds].toSorted() };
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
  [
    'a text that no page reads',
    {
      'texts/index.js': `${PROJECT['texts/index.js']}\nexport * from './stay.js';`,
      'texts/leave.js': PROJECT['texts/leave.js'].replace('mark(leave)', 'mark(leave, 2)'),
      'texts/stay.js': "export const stay = () => 'stay';",
    },
    [],
  ],
  [
    'a text that a page reads',
    { 'texts/buy.js': PROJECT['texts/buy.js'].replace('mark(buy)', 'mark(buy, 2)') },
    ['cart'],
  ],
  [
    'a text that a page reads by a name that the code only knows while it runs',
    {
      'cart.js': PROJECT['cart.js'].replace('texts.buy()', "texts['buy']()"),
    },
    ['cart'],
  ],
  [
    'a story file that is new, with a semicolon alone',
    {
      'new.stories.js': "export const show = () => 'new';\n;",
      'main.js': PROJECT['main.js'].replace(
        '{ cart',
        "{ new: () => import('./new.stories.js'), cart",
      ),
    },
    [],
  ],
  [
    'a name that every object has',
    { 'cart.js': PROJECT['cart.js'].replace("'cart '", "'cart '.constructor('cart ')") },
    ['cart'],
  ],
])('finds the pages that a change of %s can touch', async (_change, files, pages) => {
  const { seen, unseen } = await findTouchedPages(files);

  expect(seen).toStrictEqual(pages);
  // Without a look at the page, the answer can only have more pages.
  expect(unseen).toStrictEqual(expect.arrayContaining(pages));
});

function writePnpmProject(around: string, content: string): Map<string, string> {
  const dates = `node_modules/.pnpm/dates@1.0.0_${around}/node_modules/dates/index.js`;

  return new Map([
    [
      'cart.js',
      `import { format } from './${dates}';\n${PROJECT['cart.js'].replace("'cart '", "'cart ' + format() + ' '")}`,
    ],
    [dates, content],
  ]);
}

it.each<[string, string, string[]]>([
  ['only the packages around it', "export const format = () => 'today';", []],
  ['its code', "export const format = () => 'tomorrow';", ['cart']],
])('follows a package of pnpm when an update changes %s', async (_change, content, pages) => {
  const project = {
    ...PROJECT,
    ...Object.fromEntries(writePnpmProject('one', "export const format = () => 'today';")),
  };

  const change = Object.fromEntries(writePnpmProject('other', content));

  const { seen } = await findTouchedPages(change, project);

  expect(seen).toStrictEqual(pages);
});

// A product with more pages than somebody looks at after each change.
const PAGE_COUNT = 25;
const SEEN_COUNT = 5;

// Every page imports the router, and the router imports every page.
interface RoutedProject {
  readonly files: Files;
  readonly pages: readonly string[];
}

function writeRoutedProject(count: number): RoutedProject {
  const pages = Array.from({ length: count }, (_page, place) => `page-${String(place)}`);

  const files = pages.flatMap<[string, string]>((page, place) => [
    [`${page}.js`, `export function Page${String(place)}() { return '${page}'; }`],
    [
      `${page}.stories.js`,
      `import { show as open } from './router.js';\nexport const show = () => open(${String(place)});`,
    ],
  ]);

  const imports = pages.map(
    (page, place) => `import { Page${String(place)} } from './${page}.js';`,
  );

  const routes = pages.map((_page, place) => `() => Page${String(place)}()`);
  const stories = pages.map((page) => `'${page}': () => import('./${page}.stories.js')`);

  return {
    files: {
      ...Object.fromEntries(files),
      'main.js': `export const stories = { ${stories.join(', ')} };`,
      'router.js': [
        ...imports,
        `const ROUTES = [${routes.join(', ')}];`,
        'export const show = (place) => ROUTES[place]();',
      ].join('\n'),
    },
    pages,
  };
}

async function changeRoutedProject(change: (files: Files) => Files): Promise<{
  readonly builds: Readonly<Record<'before' | 'now', ComparedBuild>>;
  readonly pages: readonly string[];
  readonly uses: ReadonlyMap<string, PageUse>;
}> {
  const { files, pages } = writeRoutedProject(PAGE_COUNT);
  const output = await buildProject('before', files);
  const changed = await buildProject('tools/now', { ...files, ...change(files) });

  return {
    builds: { before: await readBuild(output, pages), now: await readBuild(changed, pages) },
    pages,
    uses: await readUses(output, pages),
  };
}

it('leaves a page open that nobody saw, when every page imports the changed code', async () => {
  const { builds, pages, uses } = await changeRoutedProject(() => ({
    'page-3.js': "export function Page3() { return 'another page'; }",
  }));

  expect(findCodeChanges(builds, uses)).toStrictEqual({
    changedIds: new Set(['page-3']),
    isSharedChanged: false,
    uncheckedIds: new Set(),
  });

  const { changedIds, uncheckedIds } = findCodeChanges(
    builds,
    new Map([...uses].slice(0, SEEN_COUNT)),
  );

  expect([...changedIds]).toStrictEqual(['page-3']);
  expect([...uncheckedIds].toSorted()).toStrictEqual(pages.slice(SEEN_COUNT).toSorted());
});

it('tells a change that every page runs once, and marks no page for it', async () => {
  const { builds, uses } = await changeRoutedProject((files) => ({
    'router.js': files['router.js']?.replace('ROUTES[place]()', "ROUTES[place]() + '!'") ?? '',
  }));

  expect(findCodeChanges(builds, uses)).toStrictEqual({
    changedIds: new Set(),
    isSharedChanged: true,
    uncheckedIds: new Set(),
  });
});

it('leaves the addon of Soba out of the code of a product', async () => {
  const output = await buildProject('before', {
    ...PROJECT,
    'help.js': `import '@reyzai/soba-bridge/marks';\n${PROJECT['help.js']}`,
  });

  const { code } = await readBuild(output);

  expect(Object.keys(code?.map.modules ?? {})).not.toContainEqual(expect.stringContaining('marks'));
});
