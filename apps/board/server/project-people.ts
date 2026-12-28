import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';

import type { Person } from '#server/identity.ts';
import type { PersonMention } from '#server/mention.ts';

import { listObjects } from '#server/list-objects.ts';
import { findProjectId } from '#server/project-board.ts';
import { putSharedObject } from '#server/put-shared-object.ts';

const PREFIX = 'people/';

const DAY_MS = 86_400_000;

// 90 days.
const VISIT_LIFETIME_MS = 7_776_000_000;

// The page searches in the whole list, so it stays small enough for one answer.
const MAX_LISTED_PEOPLE = 1000;

// R2 deletes this many objects in one request.
const MAX_DELETED_OBJECTS = 1000;

// All metadata of an object has room for 2,048 bytes.
const MAX_PHOTO_LENGTH = 1024;

const ENCODED_TEXT = z.string().transform(decodeURIComponent);

const METADATA = z.object({
  email: ENCODED_TEXT,
  name: ENCODED_TEXT,
  // Empty for none.
  photo: ENCODED_TEXT,
});

const PROJECT_PERSON = z.object({
  // Only where two people of the project have one name.
  email: z.string().optional(),
  id: z.string(),
  name: z.string(),
  photo: z.string().optional(),
});

export type ProjectPerson = z.infer<typeof PROJECT_PERSON>;

export const PEOPLE_LIST = z.object({ people: z.array(PROJECT_PERSON) });

export type PeopleList = z.infer<typeof PEOPLE_LIST>;

interface StoredPeople {
  readonly expiredKeys: readonly string[];
  readonly people: readonly ProjectPerson[];
}

// The prefix of the default project has two slashes, because its boards have no ID in their names.
function toPrefix(projectId: string | null): string {
  return `${PREFIX}${projectId ?? ''}/`;
}

function toMetadata({ email, name, photo = '' }: Person): z.input<typeof METADATA> {
  const encodedPhoto = encodeURIComponent(photo);

  return {
    email: encodeURIComponent(email),
    name: encodeURIComponent(name),
    photo: encodedPhoto.length <= MAX_PHOTO_LENGTH ? encodedPhoto : '',
  };
}

function isExpired({ uploaded }: R2Object): boolean {
  return uploaded.getTime() + VISIT_LIFETIME_MS <= Date.now();
}

function toNameKey(name: string): string {
  return name.normalize('NFKC').toLowerCase();
}

/*
 * An empty R2 object per person and project. Its upload time is their last visit, to the day. So a person who opens
 * the board all day costs one write, and the list costs one request and wakes no board.
 */
export async function savePersonVisit(
  stories: R2Bucket,
  boardName: string,
  person: Person,
): Promise<void> {
  const key = `${toPrefix(findProjectId(boardName))}${person.id}`;
  const customMetadata = toMetadata(person);
  const saved = await stories.head(key);

  const isFresh =
    saved !== null &&
    saved.uploaded.getTime() + DAY_MS > Date.now() &&
    isDeepStrictEqual({ ...saved.customMetadata }, customMetadata);

  if (!isFresh) {
    await putSharedObject(stories, key, { customMetadata });
  }
}

// The people who opened a board of the project in the last 90 days, with the last one first.
export async function listPeople(stories: R2Bucket, boardName: string): Promise<StoredPeople> {
  const prefix = toPrefix(findProjectId(boardName));
  const objects = await listObjects(stories, { include: ['customMetadata'], prefix });

  const { expired = [], known = [] } = Object.groupBy(objects, (object) =>
    isExpired(object) ? 'expired' : 'known',
  );

  const people = known
    .toSorted((one, other) => other.uploaded.getTime() - one.uploaded.getTime())
    .slice(0, MAX_LISTED_PEOPLE)
    .map(({ customMetadata, key }) => {
      const { email, name, photo } = METADATA.parse(customMetadata);

      return { email, id: key.slice(prefix.length), name, photo };
    });

  const namesakes = Map.groupBy(people, ({ name }) => toNameKey(name));

  return {
    expiredKeys: expired.map(({ key }) => key),
    people: people.map(({ email, id, name, photo }) => {
      const isNameShared = (namesakes.get(toNameKey(name))?.length ?? 0) > 1;

      return {
        email: isNameShared ? email : undefined,
        id,
        name,
        photo: photo === '' ? undefined : photo,
      };
    }),
  };
}

// Whether each one is of the project, under the name that the mention has.
export async function hasPeople(
  stories: R2Bucket,
  boardName: string,
  mentions: readonly PersonMention[],
): Promise<boolean> {
  const prefix = toPrefix(findProjectId(boardName));

  const answers = await Promise.all(
    mentions.map(async ({ id, name }) => {
      const person = await stories.head(`${prefix}${id}`);

      return (
        person !== null && !isExpired(person) && METADATA.parse(person.customMetadata).name === name
      );
    }),
  );

  return answers.every(Boolean);
}

export async function deletePeople(stories: R2Bucket, keys: readonly string[]): Promise<void> {
  const parts = Array.from(
    { length: Math.ceil(keys.length / MAX_DELETED_OBJECTS) },
    (_part, index) => keys.slice(index * MAX_DELETED_OBJECTS, (index + 1) * MAX_DELETED_OBJECTS),
  );

  await Promise.all(parts.map(async (part) => stories.delete(part)));
}

export async function deleteProjectPeople(
  stories: R2Bucket,
  projectId: string | null,
): Promise<void> {
  const objects = await listObjects(stories, { prefix: toPrefix(projectId) });

  await deletePeople(
    stories,
    objects.map(({ key }) => key),
  );
}
