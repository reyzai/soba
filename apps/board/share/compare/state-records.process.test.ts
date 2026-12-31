import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { RecordStore } from './state-records.ts';

const CHROME = 'chrome 1';

const FULL = { classes: ['red', 'wide'], functions: ['Cart'], pictures: ['one'] };
const EMPTY = { classes: ['wide'], functions: ['Cart', 'Hint'], pictures: ['two', 'three'] };

const RECORDS = new Map([
  ['cart--full', FULL],
  ['cart--empty', EMPTY],
]);

let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'soba-records-'));
});

afterEach(async () => {
  await rm(folder, { force: true, recursive: true });
});

it('keeps the records of a build, also when two saves run at once', async () => {
  const store = new RecordStore(folder, CHROME);

  await Promise.all([store.save('first', RECORDS), store.save('first', RECORDS)]);

  expect(await store.read('first')).toStrictEqual(RECORDS);
  expect(await store.listBuilds()).toStrictEqual(['first']);
});

it('reads no record of another browser, whose pictures differ', async () => {
  await new RecordStore(folder, CHROME).save('first', RECORDS);

  expect(await new RecordStore(folder, 'chrome 2').read('first')).toStrictEqual(new Map());
});

it('removes the records of the builds that are gone', async () => {
  const store = new RecordStore(folder, CHROME);

  await store.save('first', RECORDS);
  await store.save('second', RECORDS);
  await store.removeOthers(new Set(['second']));

  expect(await store.listBuilds()).toStrictEqual(['second']);
});
