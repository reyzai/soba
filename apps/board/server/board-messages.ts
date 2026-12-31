import { MESSAGE_ADDRESS } from '@soba/bridge/message-texts';
import { z } from 'zod';

import { AGENT_RUNS } from '#server/agent-run.ts';
import { PLACE } from '#server/place.ts';
import { TEXT_EDIT, TEXT_LOCK } from '#server/text-edit.ts';
import { THREAD, THREAD_PAGE } from '#server/thread.ts';

const MAX_ID_LENGTH = 64;

// A position on a screen of the board, in the screen's own pixels.
const CURSOR = z.object({
  screen: PLACE,
  x: z.number(),
  y: z.number(),
});

export const CLIENT_MESSAGE = z.discriminatedUnion('type', [
  // All runs of the agents of this person, after each change of one.
  z.object({ runs: AGENT_RUNS, type: z.literal('agent-runs') }),
  z.object({ cursor: CURSOR.nullable(), type: z.literal('cursor') }),
  z.object({ id: z.string().max(MAX_ID_LENGTH).nullable(), type: z.literal('follow') }),
  z.object({ type: z.literal('invite') }),
  // The person still types.
  z.object({ type: z.literal('keep-text-lock') }),
  // Takes a message to edit it. The person of the message before it lets it go only for a take-over.
  z.object({
    isTakeover: z.boolean(),
    message: MESSAGE_ADDRESS,
    type: z.literal('lock-text'),
  }),
  z.object({ place: PLACE.nullable(), type: z.literal('look') }),
  // Asks for the threads after the `next` of the last `threads` message, or for the first ones.
  z.object({ after: z.number().nullable(), type: z.literal('read-threads') }),
  z.object({ type: z.literal('unlock-text') }),
]);

export type ClientMessage = z.infer<typeof CLIENT_MESSAGE>;

// One open page of a board. A person with two pages is two participants.
export const PARTICIPANT = z.object({
  // None is no field, as on a server from before the runs.
  agentRuns: AGENT_RUNS.optional(),
  color: z.string(),
  id: z.string(),
  name: z.string(),
  // The ID of the person. It is in their live board and in the author of their comments.
  personId: z.string(),
  photo: z.string().optional(),
  place: z.string().nullable(),
});

export type ServerParticipant = z.infer<typeof PARTICIPANT>;

const IDS = z.array(z.string());
const THREAD_IDS = z.array(z.number());
const TEXT_EDITS = z.array(TEXT_EDIT);
const TEXT_LOCKS = z.array(TEXT_LOCK);

// Whether the owner of the live board shares now, so each saved text goes into their code by itself. A server
// from before tells nothing about it.
const IS_SHARE_RUNNING = z.boolean().default(false);

/*
 * A binary frame is no message: it holds mirror events. The board relays it as it is to the
 * followers of its sender. A follower gets frames of the person in its last `following` message.
 */
export const SERVER_MESSAGE = z.discriminatedUnion('type', [
  // Somebody compared the pages of a version with others.
  z.object({ type: z.literal('changes') }),
  z.object({ id: z.string(), runs: AGENT_RUNS, type: z.literal('agent-runs') }),
  z.object({ cursor: CURSOR.nullable(), id: z.string(), type: z.literal('cursor') }),
  z.object({ followerIds: IDS, type: z.literal('followed') }),
  z.object({ id: z.string().nullable(), type: z.literal('following') }),
  // The participant with this ID asks the others to follow them.
  z.object({ id: z.string(), type: z.literal('invited') }),
  z.object({ participant: PARTICIPANT, type: z.literal('joined') }),
  z.object({ id: z.string(), type: z.literal('left') }),
  z.object({ id: z.string(), place: z.string().nullable(), type: z.literal('looked') }),
  // All edits and all locks, after each change of one.
  z.object({
    edits: TEXT_EDITS,
    isShareRunning: IS_SHARE_RUNNING,
    type: z.literal('text-edits'),
  }),
  z.object({ locks: TEXT_LOCKS, type: z.literal('text-locks') }),
  // A thread is new or changed. It takes the place of the one with the same ID.
  z.object({
    // Whether a comment in it calls for this person, who did not look at it since.
    isUnread: z.boolean().optional(),
    thread: THREAD,
    type: z.literal('thread'),
  }),
  z.object({ id: z.number(), type: z.literal('thread-deleted') }),
  THREAD_PAGE.extend({
    type: z.literal('threads'),
    // The ones of this page.
    unreadThreadIds: THREAD_IDS.optional(),
  }),
  z.object({ id: z.string(), type: z.literal('version') }),
  z.object({
    id: z.string(),
    isShareRunning: IS_SHARE_RUNNING,
    participants: z.array(PARTICIPANT),
    textEdits: TEXT_EDITS,
    textLocks: TEXT_LOCKS,
    type: z.literal('welcome'),
    version: z.string().nullable(),
  }),
]);

export type ServerMessage = z.infer<typeof SERVER_MESSAGE>;
