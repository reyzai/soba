// @vitest-environment node

import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { markParaglideMessages } from './paraglide.ts';

const SETTINGS = {
  locales: ['en', 'tr'],
  'plugin.inlang.messageFormat': { pathPattern: './messages/{locale}.json' },
};

const ENGLISH = {
  $schema: 'https://inlang.com/schema/inlang-message-format',
  cancel: 'Cancel',
  sent: [{ match: { 'countPlural=*': '{count} invites', 'countPlural=one': '{count} invite' } }],
};

const TURKISH = { cancel: 'Vazgeç', sent: '{#link}{count}{/link} davet' };

const COUNT = { isTag: false, text: '{count}' };
const LINK_START = { isTag: true, text: '{#link}' };
const LINK_END = { isTag: true, text: '{/link}' };

// Two of the files that the compiler of Paraglide writes.
const COMPILED = {
  '_index.js': "export * from './cancel1.js';\nexport * from './sent1.js';",
  'cancel1.js': 'const cancel1 = () => \'Cancel\';\nexport { cancel1 as "cancel" }',
  'sent1.js': 'const sent1 = () => \'Sent\';\nexport { sent1 as "sent" }',
};

// Two places show the same message, and the board reads both.
const APP = [
  `import { readMarks } from ${JSON.stringify(path.join(import.meta.dirname, 'mark-message.ts'))};`,
  "import { m } from './src/paraglide/messages.js';",
  'export const shown = readMarks(m.cancel() + m.cancel(), []);',
].join('\n');

let repository = '';

async function writeFiles(folder: string, files: Readonly<Record<string, string>>): Promise<void> {
  await mkdir(folder, { recursive: true });

  await Promise.all(
    Object.entries(files).map(async ([name, content]) =>
      writeFile(path.join(folder, name), content),
    ),
  );
}

async function buildApp(): Promise<ReadonlyMap<string, string>> {
  const result = await build({
    build: { lib: { entry: 'main.js', formats: ['es'] }, minify: false, write: false },
    configFile: false,
    logLevel: 'silent',
    plugins: [markParaglideMessages()],
    root: path.join(repository, 'apps/web'),
  });

  const outputs = Array.isArray(result) ? result.flatMap(({ output }) => output) : [];

  return new Map(
    outputs.map((file) => [file.fileName, file.type === 'chunk' ? file.code : String(file.source)]),
  );
}

beforeEach(async () => {
  repository = await mkdtemp(path.join(tmpdir(), 'soba-bridge-'));

  const app = path.join(repository, 'apps/web');

  await mkdir(path.join(repository, '.git'));
  await writeFiles(path.join(app, 'project.inlang'), { 'settings.json': JSON.stringify(SETTINGS) });

  await writeFiles(path.join(app, 'messages'), {
    'en.json': JSON.stringify(ENGLISH),
    'tr.json': JSON.stringify(TURKISH),
  });

  await writeFiles(path.join(app, 'src/paraglide/messages'), COMPILED);

  await writeFiles(path.join(app, 'src/paraglide'), {
    'messages.js': "export * as m from './messages/_index.js';",
  });

  await writeFiles(app, { 'main.js': APP });
});

afterEach(async () => {
  await rm(repository, { recursive: true });
});

it('writes where the text of each message is', async () => {
  const files = await buildApp();

  expect(JSON.parse(files.get('texts.json') ?? '')).toStrictEqual({
    'apps/web': {
      files: { en: 'apps/web/messages/en.json', tr: 'apps/web/messages/tr.json' },
      messages: {
        cancel: {
          places: 2,
          texts: {
            en: [{ form: null, path: ['cancel'], placeholders: [], text: 'Cancel' }],
            tr: [{ form: null, path: ['cancel'], placeholders: [], text: 'Vazgeç' }],
          },
        },
        sent: {
          places: 0,
          texts: {
            en: [
              {
                form: 'other',
                path: ['sent', 0, 'match', 'countPlural=*'],
                placeholders: [COUNT],
                text: '{count} invites',
              },
              {
                form: 'one',
                path: ['sent', 0, 'match', 'countPlural=one'],
                placeholders: [COUNT],
                text: '{count} invite',
              },
            ],
            tr: [
              {
                form: null,
                path: ['sent'],
                placeholders: [LINK_START, COUNT, LINK_END],
                text: '{#link}{count}{/link} davet',
              },
            ],
          },
        },
      },
      reserved: ['{', '}', '\\'],
    },
  });
});

it('marks the messages that the pages use, and brings no other one into the build', async () => {
  const code = [...(await buildApp())].find(([name]) => name.endsWith('js'))?.[1] ?? '';
  const bundle = path.join(repository, 'bundle.mjs');

  await writeFile(bundle, code);

  const app: unknown = await import(bundle);
  const cancel = { message: { catalog: 'apps/web', key: 'cancel' }, text: 'Cancel' };

  expect(app).toMatchObject({ shown: [cancel, cancel] });
  expect(code).not.toContain('Sent');
});

it('stops the build when the compiler writes a message in another way', async () => {
  await cp(
    path.join(repository, 'apps/web/main.js'),
    path.join(repository, 'apps/web/src/paraglide/messages/cancel1.js'),
  );

  await expect(buildApp()).rejects.toThrow('cancel1.js holds no message');
});
