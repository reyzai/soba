import { z } from 'zod';

import { THREAD } from '#server/thread.ts';

const CREATED_THREAD = z.object({ thread: THREAD });

export const LOCAL_BOARD_NAME = 'this-mac';

interface LocalThread {
  readonly place?: Readonly<Record<'screen' | 'state', string>>;
  readonly text: string;
}

function toThreadsAddress(boardAddress: string): string {
  return new URL(`/api/boards/${LOCAL_BOARD_NAME}/threads`, boardAddress).href;
}

// Opens a thread as a person does on the page of the board of this computer, and answers its ID.
export async function openLocalThread(
  boardAddress: string,
  { place = { screen: 'Shop / Cart', state: 'Empty' }, text }: LocalThread,
): Promise<number> {
  const response = await fetch(toThreadsAddress(boardAddress), {
    body: JSON.stringify({ place: JSON.stringify(place), point: { x: 1, y: 1 }, text }),
    headers: { 'content-type': 'application/json', origin: new URL(boardAddress).origin },
    method: 'POST',
  });

  return CREATED_THREAD.parse(await response.json()).thread.id;
}

export async function deleteLocalThreads(boardAddress: string): Promise<void> {
  const threads = toThreadsAddress(boardAddress);
  const list = await fetch(threads);

  const { threads: open } = z.object({ threads: z.array(THREAD) }).parse(await list.json());

  await Promise.all(
    open.map(async ({ comments, id }) =>
      fetch(`${threads}/${id}/comments/${comments[0]?.id}`, {
        headers: { origin: new URL(boardAddress).origin },
        method: 'DELETE',
      }),
    ),
  );
}
