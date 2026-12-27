import { reset } from 'cloudflare:test';
import { afterEach, describe, expect, it } from 'vitest';

import type { Refusal, ReportedText } from '#server/text-edit.ts';

import type { Texts } from './text-edit-request.ts';

import { ALICE, BOB, CI } from './access-token.ts';
import { openBoard } from './board-socket.ts';
import {
  COUNT,
  COUNT_PATH,
  INVITE,
  INVITE_PATH,
  MAIN_BOARD,
  publishEdits,
  readEdits,
  readTextList,
  readWelcomeEdits,
  requestEdit,
  saveInvite,
  saveMessage,
  TEXTS,
  uploadTexts,
} from './text-edit-request.ts';

const OK = 200;
const BAD_REQUEST = 400;
const FORBIDDEN = 403;

const PULL_REQUEST_URL = 'https://git.example.com/acme/web/pull/7';

// A deleted board cleans up once more at its alarm, and that would interrupt the uploads of the next test.
afterEach(reset);

async function publishInvite(text: string): Promise<void> {
  await publishEdits(await saveInvite(MAIN_BOARD, text));
}

function toReportedInvite(text: string, refusal: Refusal | null = null): ReportedText {
  return { ...INVITE, locale: 'en', path: INVITE_PATH, refusal, text };
}

// The command tells the board what it did with a text, and which pull request is open.
async function report(
  text: ReportedText,
  url: string | null = PULL_REQUEST_URL,
): Promise<Response> {
  return requestEdit(BOB, MAIN_BOARD, {
    body: { texts: [text], url },
    headers: {},
    path: '/pull-request',
  });
}

async function holdInvite(text: string): Promise<Response> {
  return report(toReportedInvite(text));
}

async function uploadInvite(invite: Texts['invite']): Promise<void> {
  await uploadTexts(MAIN_BOARD, { ...TEXTS, invite });
}

describe('the texts of a board', () => {
  it('go to the tool of a person, and to nobody else', async () => {
    const board = 'branch:read-texts';

    await uploadTexts(board);
    await saveInvite(board);

    const response = await requestEdit(BOB, board, { headers: {}, method: 'GET' });

    const others = await Promise.all([
      requestEdit(BOB, board, { method: 'GET' }),
      requestEdit(CI, board, { headers: {}, method: 'GET' }),
    ]);

    expect(await readTextList(response)).toMatchObject([{ from: 'Invite', to: 'Ask' }]);
    expect(others.map(({ status }) => status)).toStrictEqual([FORBIDDEN, FORBIDDEN]);
  });
});

describe('a text in a pull request', () => {
  it('names the pull request on each open page', async () => {
    await uploadTexts(MAIN_BOARD);
    await publishInvite('Ask');

    const alice = await openBoard(ALICE, MAIN_BOARD);
    const response = await holdInvite('Ask');

    expect(response.status).toBe(OK);

    expect(await readEdits(alice)).toMatchObject([
      { publication: { pullRequest: { text: 'Ask', url: PULL_REQUEST_URL } }, to: 'Ask' },
    ]);
  });

  it('is there only after somebody published it', async () => {
    await uploadTexts(MAIN_BOARD);
    await saveInvite(MAIN_BOARD);
    await holdInvite('Ask');

    expect(await readWelcomeEdits(MAIN_BOARD)).toMatchObject([{ publication: null }]);
  });

  it('hands its pull request on to the text that somebody publishes after it', async () => {
    await uploadTexts(MAIN_BOARD);
    await publishInvite('Ask');
    await holdInvite('Ask');
    await publishInvite('Bring in');

    expect(await readWelcomeEdits(MAIN_BOARD)).toMatchObject([
      { from: 'Invite', publication: { pullRequest: { text: 'Ask' } }, to: 'Bring in' },
    ]);
  });

  it('stays when somebody publishes the original text, until the pull request holds that', async () => {
    await uploadTexts(MAIN_BOARD);
    await publishInvite('Ask');
    await holdInvite('Ask');
    await publishInvite('Invite');

    expect(await readWelcomeEdits(MAIN_BOARD)).toMatchObject([
      { publication: { pullRequest: { text: 'Ask' } }, to: 'Invite' },
    ]);

    await holdInvite('Invite');

    expect(await readWelcomeEdits(MAIN_BOARD)).toStrictEqual([]);
  });

  it('ends without a pull request when the code still has the original text', async () => {
    await uploadTexts(MAIN_BOARD);
    await publishInvite('Ask');
    await holdInvite('Ask');
    await publishInvite('Invite');
    await report(toReportedInvite('Invite'), null);

    expect(await readWelcomeEdits(MAIN_BOARD)).toStrictEqual([]);
  });

  it('says why the command left it out, until the next version of the board', async () => {
    await uploadTexts(MAIN_BOARD);
    await publishInvite('Ask');
    await report(toReportedInvite('Ask', 'conflict'), null);

    expect(await readWelcomeEdits(MAIN_BOARD)).toMatchObject([
      { publication: { pullRequest: null, refusal: 'conflict' } },
    ]);

    await uploadTexts(MAIN_BOARD, { ...TEXTS, count: '{count} person' });

    expect(await readWelcomeEdits(MAIN_BOARD)).toMatchObject([{ publication: { refusal: null } }]);
  });

  it('comes from the tool of a person with a link, and from nobody else', async () => {
    const board = 'branch:refused-hold';
    const path = '/pull-request';
    const texts = [toReportedInvite('Ask')];
    const body = { texts, url: PULL_REQUEST_URL };

    await uploadTexts(board);

    const responses = await Promise.all([
      requestEdit(BOB, board, { body, path }),
      requestEdit(CI, board, { body, headers: {}, path }),
      requestEdit(BOB, board, { body: { texts, url: 'data:text/html,a' }, headers: {}, path }),
    ]);

    expect(responses.map(({ status }) => status)).toStrictEqual([
      FORBIDDEN,
      FORBIDDEN,
      BAD_REQUEST,
    ]);
  });
});

describe('a new version of the board', () => {
  it('ends a text of a pull request that the code has now', async () => {
    await uploadTexts(MAIN_BOARD);
    await publishInvite('Ask');
    await holdInvite('Ask');
    await uploadInvite('Ask');

    expect(await readWelcomeEdits(MAIN_BOARD)).toStrictEqual([]);
  });

  // Another change or a review wrote it, and the board cannot tell which.
  it('keeps a text of a pull request beside a text that nobody published here', async () => {
    await uploadTexts(MAIN_BOARD);
    await publishInvite('Ask');
    await holdInvite('Ask');
    await uploadInvite('Ask a person');

    expect(await readWelcomeEdits(MAIN_BOARD)).toMatchObject([
      { conflict: { text: 'Ask a person' }, to: 'Ask' },
    ]);
  });

  it('keeps a later text out of a merged one with other variables', async () => {
    const place = { locale: 'en', path: COUNT_PATH };

    await uploadTexts(MAIN_BOARD);
    await publishEdits(await saveMessage(MAIN_BOARD, COUNT, { ...place, text: '{count} person' }));

    await report({ ...COUNT, ...place, refusal: null, text: '{total} person' });

    await saveMessage(MAIN_BOARD, COUNT, { ...place, text: '{count} people' });
    await uploadTexts(MAIN_BOARD, { ...TEXTS, count: '{total} person' });

    const edits = await readWelcomeEdits(MAIN_BOARD);

    expect(edits.at(-1)).toMatchObject({
      conflict: { text: '{total} person' },
      from: TEXTS.count,
      to: '{count} people',
    });
  });

  it('keeps a text of a pull request that is not merged', async () => {
    await uploadTexts(MAIN_BOARD);
    await publishInvite('Ask');
    await holdInvite('Ask');
    await uploadTexts(MAIN_BOARD, { ...TEXTS, count: '{count} person' });

    expect(await readWelcomeEdits(MAIN_BOARD)).toHaveLength(1);
  });

  it('gives a later text the merged one to replace', async () => {
    await uploadTexts(MAIN_BOARD);
    await publishInvite('Ask');
    await holdInvite('Ask');
    await publishInvite('Bring in');
    await uploadInvite('Ask');

    expect(await readWelcomeEdits(MAIN_BOARD)).toMatchObject([
      { conflict: null, from: 'Ask', publication: { pullRequest: null }, to: 'Bring in' },
    ]);
  });

  it('shows the text of the code beside a new text that waits, until somebody writes again', async () => {
    await uploadTexts(MAIN_BOARD);
    await publishInvite('Ask');
    await uploadInvite('Add');

    expect(await readWelcomeEdits(MAIN_BOARD)).toMatchObject([
      { conflict: { text: 'Add' }, from: 'Invite', to: 'Ask' },
    ]);

    await publishInvite('Ask');

    expect(await readWelcomeEdits(MAIN_BOARD)).toMatchObject([
      { conflict: null, from: 'Add', to: 'Ask' },
    ]);
  });

  it('says when the code has no such text any more, and takes that back', async () => {
    await uploadTexts(MAIN_BOARD);
    await publishInvite('Ask');
    await uploadInvite(null);

    expect(await readWelcomeEdits(MAIN_BOARD)).toMatchObject([{ conflict: { text: null } }]);

    await uploadTexts(MAIN_BOARD);

    expect(await readWelcomeEdits(MAIN_BOARD)).toMatchObject([{ conflict: null }]);
  });
});
