import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';

import type { Catalog, Catalogs, MessageText, Placeholder } from './message-texts.ts';

import { TAG } from './text-tags.ts';

const JSON_VALUE = z.json();
const TEXT = z.string();
const GROUP = z.record(z.string(), JSON_VALUE);

type JsonValue = z.infer<typeof JSON_VALUE>;

const SIGNS = new RegExp(`[{}]|${TAG.source}`, 'gu');
const BRACES = ['{', '}'];
const ANGLES = ['<', '>'];

// The message files of one app or package.
export interface CatalogFiles {
  // The JSON file of each locale.
  readonly files: Readonly<Record<string, string>>;
  // The name that the marks give as `catalog`.
  readonly name: string;
}

/*
 * The tags of a text, and its variables in single or double braces. A variable with forms, such as an ICU
 * plural, holds other braces and is one placeholder.
 */
function findPlaceholders(text: string): Placeholder[] {
  const placeholders: Placeholder[] = [];
  let depth = 0;
  let start = 0;

  for (const { 0: sign, index } of text.matchAll(SIGNS)) {
    if (sign === '{') {
      start = depth === 0 ? index : start;
      depth += 1;
    } else if (sign === '}') {
      depth = Math.max(depth - 1, 0);

      if (depth === 0) {
        placeholders.push({ isTag: false, text: text.slice(start, index + 1) });
      }
    } else if (depth === 0) {
      placeholders.push({ isTag: true, text: sign });
    }
  }

  return placeholders;
}

// The texts of a file, flat or in groups. A number or a switch in it is no text.
function listTexts(value: JsonValue, place: MessageText['path']): MessageText[] {
  const { data: text } = TEXT.safeParse(value);

  if (text !== undefined) {
    return [{ form: null, path: place, placeholders: findPlaceholders(text), text }];
  }

  if (Array.isArray(value)) {
    return value.flatMap((item, index) => listTexts(item, [...place, index]));
  }

  const { data: group = {} } = GROUP.safeParse(value);

  return Object.entries(group).flatMap(([name, item]) => listTexts(item, [...place, name]));
}

async function findRepository(folder: string): Promise<string> {
  const parent = path.dirname(folder);

  if (parent === folder) {
    throw new Error('The message files are in no git repository.');
  }

  try {
    await access(path.join(folder, '.git'));

    return folder;
  } catch {
    return findRepository(parent);
  }
}

async function readCatalog({ files }: CatalogFiles, folder: string): Promise<Catalog> {
  const catalog: Catalog = { files: {}, messages: {}, reserved: BRACES };

  const contents = await Promise.all(
    Object.entries(files).map(async ([locale, name]) => {
      const file = path.resolve(folder, name);
      const repository = await findRepository(path.dirname(file));
      const content = JSON_VALUE.parse(JSON.parse(await readFile(file, 'utf-8')));

      return { file: path.relative(repository, file), locale, texts: listTexts(content, []) };
    }),
  );

  for (const { file, locale, texts } of contents) {
    catalog.files[locale] = file;

    for (const text of texts) {
      const key = text.path.join('.');

      catalog.messages[key] = { texts: { ...catalog.messages[key]?.texts, [locale]: [text] } };
    }
  }

  const hasTags = contents.some(({ texts }) =>
    texts.some(({ placeholders }) => placeholders.some(({ isTag }) => isTag)),
  );

  return hasTags ? { ...catalog, reserved: [...BRACES, ...ANGLES] } : catalog;
}

/*
 * Reads the messages out of JSON files. The key of a message in a group has the names of the groups before it,
 * with a dot between them. The paths of the files start at `folder`.
 */
export async function readCatalogs(
  catalogs: readonly CatalogFiles[],
  folder: string,
): Promise<Catalogs> {
  const entries = await Promise.all(
    catalogs.map(async (files) => [files.name, await readCatalog(files, folder)] as const),
  );

  return Object.fromEntries(entries);
}
