import type { Plugin } from 'vite';

import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

import type { Catalog, Catalogs, MessageText, Placeholder } from './message-texts.ts';

import { TEXTS_FILE } from './message-texts.ts';

const COMPILED_MESSAGE = /\/paraglide\/messages\/(?!_index\.js$)[^/]+\.js$/u;
const EXPORTED_MESSAGE = /export \{ (?<name>\w+) as (?<key>"[^"]+") \}/u;

const SOURCE_FILE = /\.[jt]sx?$/u;
// A person of the app sees no text of these.
const STORY_OR_TEST = /\.(?:stories|test)\.[jt]sx?$/u;
const MESSAGE_IMPORT = /import \{ m \} from ["'][^"']*paraglide\/messages/u;
const MESSAGE_USE = /\bm\.(?<key>\w+)/gu;

const PLACEHOLDER_PATTERN = /\{(?<tag>[#/])?[^{}]*\}/gu;

// No person writes these signs. The first two build a placeholder, and the last one escapes them.
const RESERVED = ['{', '}', '\\'];

const MARK_MODULE = fileURLToPath(new URL('mark-message.ts', import.meta.url));

const SETTINGS = z.object({
  locales: z.array(z.string()),
  'plugin.inlang.messageFormat': z.object({ pathPattern: z.string() }),
});

// Paraglide names a form by its selectors, such as `count=*, countPlural=one`. The star stands for every
// other value.
function readForm(match: string): string {
  const names = match
    .split(', ')
    .map((selector) => selector.slice(selector.indexOf('=') + 1))
    .filter((value) => value !== '*');

  return names.length === 0 ? 'other' : names.join(', ');
}

// The path starts below the key of the message.
function parseText(text: string, form: string | null, place: MessageText['path']): MessageText {
  const placeholders = [...text.matchAll(PLACEHOLDER_PATTERN)].map(
    ({ 0: placeholder, groups }): Placeholder => ({
      isTag: groups?.['tag'] !== undefined,
      text: placeholder,
    }),
  );

  return { form, path: place, placeholders, text };
}

const PLAIN_MESSAGE = z.string().transform((text) => [parseText(text, null, [])]);

const VARIANT = z.object({ match: z.record(z.string(), z.string()) });

// A message with forms, such as a plural, holds one text for each form.
const MESSAGE_WITH_FORMS = z
  .array(VARIANT)
  .transform((variants) =>
    variants.flatMap(({ match }, index) =>
      Object.entries(match).map(([name, text]) =>
        parseText(text, readForm(name), [index, 'match', name]),
      ),
    ),
  );

const MESSAGE_FILE = z.record(z.string(), z.union([PLAIN_MESSAGE, MESSAGE_WITH_FORMS]));

// A folder with a `project.inlang`, which holds the messages of one app or package.
interface Project {
  readonly folder: string;
  readonly name: string;
  readonly repository: string;
}

// The closest folder that holds both the file and `name`.
async function findParentFolder(file: string, name: string): Promise<string> {
  const folder = path.dirname(file);

  if (folder === file) {
    throw new Error(`No parent folder holds ${name}.`);
  }

  try {
    await access(path.join(folder, name));

    return folder;
  } catch {
    return findParentFolder(folder, name);
  }
}

async function findProject(messageFolder: string): Promise<Project> {
  const folder = await findParentFolder(messageFolder, 'project.inlang');
  const repository = await findParentFolder(folder, '.git');

  return { folder, name: path.relative(repository, folder), repository };
}

async function readCatalog(
  { folder, repository }: Project,
  places: ReadonlyMap<string, number>,
): Promise<Catalog> {
  const settings = await readFile(path.join(folder, 'project.inlang/settings.json'), 'utf-8');

  const { locales, 'plugin.inlang.messageFormat': format } = SETTINGS.parse(JSON.parse(settings));

  const catalog: Catalog = { files: {}, messages: {}, reserved: RESERVED };

  const contents = await Promise.all(
    locales.map(async (locale) => {
      const file = path.join(folder, format.pathPattern.replace('{locale}', locale));

      return {
        file,
        locale,
        messages: MESSAGE_FILE.parse(JSON.parse(await readFile(file, 'utf-8'))),
      };
    }),
  );

  for (const { file, locale, messages } of contents) {
    catalog.files[locale] = path.relative(repository, file);

    for (const [key, texts] of Object.entries(messages)) {
      if (key !== '$schema') {
        catalog.messages[key] = {
          places: places.get(key) ?? 0,
          texts: {
            ...catalog.messages[key]?.texts,
            [locale]: texts.map(({ form, path: place, placeholders, text }) => ({
              form,
              path: [key, ...place],
              placeholders,
              text,
            })),
          },
        };
      }
    }
  }

  return catalog;
}

/*
 * Marks each message that Paraglide compiled, so a page of the board can tell which message a text
 * shows. `texts.json` in the build says where the texts of the messages are. Only the build of a
 * Storybook takes this plugin, because the marks are not for the people who use the app.
 */
export function markParaglideMessages(): Plugin {
  // The project of each folder with compiled messages.
  const projects = new Map<string, Promise<Project>>();
  // The keys in each file of the apps, one time for each place.
  const usedKeys = new Map<string, readonly string[]>();

  function countPlaces({ folder }: Project): ReadonlyMap<string, number> {
    const places = new Map<string, number>();

    for (const [file, keys] of usedKeys) {
      if (file.startsWith(`${folder}/`)) {
        for (const key of keys) {
          places.set(key, (places.get(key) ?? 0) + 1);
        }
      }
    }

    return places;
  }

  async function markMessageFile(code: string, id: string): Promise<string> {
    const message = EXPORTED_MESSAGE.exec(code)?.groups;

    if (message === undefined) {
      throw new Error(`${id} holds no message that this plugin can mark.`);
    }

    const folder = path.dirname(id);
    const project = projects.get(folder) ?? findProject(folder);

    projects.set(folder, project);

    const { name: catalog } = await project;
    const { key, name } = message;

    return [
      `import { markMessage } from ${JSON.stringify(MARK_MODULE)};`,
      code.replace(EXPORTED_MESSAGE, ''),
      // Without the note, the build keeps the messages that no page uses.
      `const marked = /* @__PURE__ */ markMessage(${name}, { catalog: ${JSON.stringify(catalog)}, key: ${key} });`,
      `export { marked as ${key} };`,
    ].join('\n');
  }

  return {
    apply: 'build',
    async generateBundle() {
      const found = await Promise.all(projects.values());

      const catalogs = await Promise.all(
        found
          .toSorted((first, second) => (first.name < second.name ? -1 : 1))
          .map(
            async (project) =>
              [project.name, await readCatalog(project, countPlaces(project))] as const,
          ),
      );

      const content: Catalogs = Object.fromEntries(catalogs);

      this.emitFile({ fileName: TEXTS_FILE, source: JSON.stringify(content), type: 'asset' });
    },
    name: 'mark-paraglide-messages',
    transform: {
      filter: { id: SOURCE_FILE },
      async handler(code, id) {
        if (COMPILED_MESSAGE.test(id)) {
          return { code: await markMessageFile(code, id), map: null };
        }

        if (MESSAGE_IMPORT.test(code) && !STORY_OR_TEST.test(id)) {
          usedKeys.set(
            id,
            [...code.matchAll(MESSAGE_USE)].map(({ 1: key = '' }) => key),
          );
        }

        return null;
      },
      // The code as a person wrote it.
      order: 'pre',
    },
  };
}
