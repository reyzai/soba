import type { Catalogs } from '@soba/bridge/message-texts';

import { CATALOGS, dropPrototype, TEXTS_FILE } from '@soba/bridge/message-texts';
import { DurableObject } from 'cloudflare:workers';

import type { ServerMessage } from '#server/board-messages.ts';
import type { Identity, Person } from '#server/identity.ts';
import type { Mention } from '#server/mention.ts';
import type { PageUseList, SeenPage } from '#server/page-uses.ts';
import type { Publication } from '#server/publication.ts';
import type { TextEditOutcome } from '#server/text-edit-store.ts';
import type { Editor, PullRequestReport, TextDraft, TextEdit } from '#server/text-edit.ts';
import type { ThreadBoard } from '#server/thread-api.ts';
import type {
  CommentAddress,
  DeletionOutcome,
  ThreadFailure,
  ThreadOutcome,
} from '#server/thread-store.ts';
import type {
  Author,
  CommentDraft,
  ReplyDraft,
  ThreadDraft,
  ThreadPage,
  ThreadQuery,
  ThreadStatus,
} from '#server/thread.ts';
import type { Looks, NewComparison, ScopeStart, VersionChanges } from '#server/version-changes.ts';
import type { PublishOutcome, Upload, UploadOutcome } from '#server/version-store.ts';
import type { CreatedVersion, Manifest } from '#server/version.ts';

import { verifyAccessToken } from '#server/access-token.ts';
import { addBoardToList, removeBoardFromList } from '#server/board-list.ts';
import { InUseMark } from '#server/in-use-mark.ts';
import { LastUse } from '#server/last-use.ts';
import { findOwnerId } from '#server/live-board.ts';
import { findPersonMentions } from '#server/mention.ts';
import { migrate } from '#server/migrations.ts';
import { deleteNewStates } from '#server/new-states.ts';
import { OpenThreadCount } from '#server/open-thread-count.ts';
import { hasPeople, savePersonVisit } from '#server/project-people.ts';
import { saveBoardEnd } from '#server/project-store.ts';
import { Room } from '#server/room.ts';
import { RunningShares } from '#server/running-shares.ts';
import { TextEditStore } from '#server/text-edit-store.ts';
import { ThreadStore } from '#server/thread-store.ts';
import { UnreadComments } from '#server/unread-comments.ts';
import { VersionChangeStore } from '#server/version-change-store.ts';
import { VersionStore } from '#server/version-store.ts';

const SWITCHING_PROTOCOLS = 101;
const UNAUTHORIZED = 401;

// The end of the address where a running share opens its socket. A page opens another one.
const SHARE_PATH = '/text-edits/socket';

const ROOM_CHECK_MS = 60_000;

// Somebody who loads the page again leaves the board for a moment.
const ARRIVAL_DELAY_MS = 5000;

// Several comments in a row count once.
const COUNT_DELAY_MS = 5000;

// Five minutes.
const NEXT_TRY_MS = 300_000;

export class Board extends DurableObject<Env> implements ThreadBoard {
  // The Worker reaches a board by its name alone, so the ID always carries it.
  readonly #name = this.ctx.id.name ?? '';
  readonly #inUseMark = new InUseMark(this.ctx.storage, this.env.STORIES, this.#name);
  readonly #lastUse = new LastUse(this.ctx.storage, this.#name);
  readonly #openThreadCount = new OpenThreadCount(this.ctx.storage, this.env.STORIES, this.#name);
  readonly #room: Room;
  readonly #shares: RunningShares;
  readonly #textEdits: TextEditStore;
  readonly #threads: ThreadStore;
  readonly #unreadComments = new UnreadComments(this.ctx.storage, this.env.STORIES, this.#name);
  readonly #versionChanges = new VersionChangeStore(this.ctx.storage.sql);
  readonly #versions: VersionStore;

  public constructor(state: DurableObjectState, env: Env) {
    super(state, env);

    migrate(state.storage.sql);
    this.#textEdits = new TextEditStore(state.storage.sql);
    this.#threads = new ThreadStore(state.storage.sql, findOwnerId(this.#name));
    this.#versions = new VersionStore(state.storage, env.STORIES, this.#name);
    this.#room = new Room(state, this.#threads);
    this.#shares = new RunningShares(state);
  }

  public async createVersion(manifest: Manifest): Promise<CreatedVersion> {
    const version = this.#versions.createVersion(manifest);

    await this.#scheduleAlarm();

    return version;
  }

  public startUpload(hash: string): Upload | undefined {
    return this.#versions.startUpload(hash);
  }

  public async completeUpload(hash: string, generation: string): Promise<UploadOutcome> {
    return this.ctx.blockConcurrencyWhile(async () =>
      this.#versions.completeUpload(hash, generation),
    );
  }

  public findFileKey(versionId: string, path: string): string | undefined {
    return this.#versions.findFileKey(versionId, path);
  }

  // In the version that the board shows.
  public findCurrentFileKey(path: string): string | undefined {
    const version = this.#versions.readCurrentVersion();

    return version === undefined ? undefined : this.#versions.findFileKey(version, path);
  }

  public async publishVersion(
    id: string,
    publisher: Identity,
    publication: Publication,
  ): Promise<PublishOutcome> {
    // The list of boards is in R2. No deletion runs between the version and its entry there.
    const outcome = await this.ctx.blockConcurrencyWhile(async () =>
      this.#publishAndList(id, publisher, publication),
    );

    await this.#scheduleAlarm();
    await this.#settleTexts();

    return outcome;
  }

  // A live board of the time before the last use was kept has none, and would stay for ever.
  public async startRetention(): Promise<void> {
    if (this.#lastUse.readExpiry() === undefined) {
      this.#saveLastUse();
      await this.#scheduleAlarm();
    }
  }

  public hasVersion(id: string): boolean {
    return this.#versions.hasVersion(id);
  }

  public readCurrentVersion(): string | undefined {
    return this.#versions.readCurrentVersion();
  }

  public findPreviousVersion(id: string): string | undefined {
    return this.#versions.findPreviousVersion(id);
  }

  public saveLooks(versionId: string, looks: Looks): void {
    this.#versionChanges.saveLooks(versionId, looks);
    this.#room.announce({ type: 'changes' });
  }

  // A part of the looks, and how far the comparison is.
  public saveComparison(versionId: string, comparison: NewComparison): void {
    this.#versionChanges.saveComparison(versionId, comparison);
    this.#room.announce({ type: 'changes' });
  }

  // Answers false when the board does not have each version of the starts.
  public async saveStarts(versionId: string, starts: readonly ScopeStart[]): Promise<boolean> {
    const versionIds = starts.flatMap(({ before, now }) =>
      now === null ? [before] : [before, now],
    );

    if (!versionIds.every((id) => this.#versions.hasVersion(id))) {
      return false;
    }

    this.#versionChanges.saveStarts(versionId, starts);
    this.#room.announce({ type: 'changes' });
    await this.#scheduleAlarm();

    return true;
  }

  public listStarts(versionId: string): readonly ScopeStart[] {
    return this.#versionChanges.listStarts(versionId);
  }

  public readChanges(before: string, now: string): VersionChanges {
    return this.#versionChanges.readChanges(before, now);
  }

  public savePageUses(pages: readonly SeenPage[]): void {
    if (this.#versionChanges.uses.save(pages)) {
      this.#room.announce({ type: 'changes' });
    }
  }

  public listPageUses(after: number): PageUseList {
    return this.#versionChanges.uses.list(after);
  }

  public listThreads(query: ThreadQuery): ThreadPage {
    return this.#threads.listThreads(query);
  }

  // A board without a version is new or deleted, so a page that stays open adds nothing to it.
  public async createThread(draft: ThreadDraft, author: Author): Promise<ThreadOutcome> {
    const refusal = await this.#refuseNewComment(draft, author);

    if (refusal !== undefined) {
      return refusal;
    }

    if (this.#versions.readCurrentVersion() === undefined) {
      return { error: 'UNKNOWN_BOARD' };
    }

    const outcome = this.#announceOutcome(this.#threads.createThread(draft, author));

    await this.#scheduleAlarm();

    return outcome;
  }

  public async addReply(
    threadId: number,
    draft: ReplyDraft,
    author: Author,
  ): Promise<ThreadOutcome> {
    const refusal = await this.#refuseNewComment(draft, author);

    if (refusal !== undefined) {
      return refusal;
    }

    const outcome = this.#announceOutcome(this.#threads.addReply(threadId, draft, author));

    await this.#scheduleAlarm();

    return outcome;
  }

  public async setThreadStatus(threadId: number, status: ThreadStatus): Promise<ThreadOutcome> {
    const outcome = this.#announceOutcome(this.#threads.setStatus(threadId, status));

    await this.#scheduleAlarm();

    return outcome;
  }

  // A mention that the comment has already stays, also after its person left the project.
  public async editComment(
    address: CommentAddress,
    draft: CommentDraft,
    personId: string,
  ): Promise<ThreadOutcome> {
    const refusal = await this.#refuseMentions(draft, this.#threads.listMentions(address));

    if (refusal !== undefined) {
      return refusal;
    }

    const outcome = this.#announceOutcome(this.#threads.editComment(address, draft, personId));

    await this.#scheduleAlarm();

    return outcome;
  }

  public async markRead(threadId: number, personId: string): Promise<void> {
    const thread = this.#threads.markRead(threadId, personId);

    if (thread !== undefined) {
      this.#room.sendThread(thread, personId);
      await this.#scheduleAlarm();
    }
  }

  public async deleteComment(address: CommentAddress, personId: string): Promise<DeletionOutcome> {
    const outcome = this.#threads.deleteComment(address, personId);

    if ('error' in outcome) {
      return outcome;
    }

    if (outcome.thread === null) {
      this.#room.announce({ id: address.threadId, type: 'thread-deleted' });
    } else {
      this.#room.announceThread(outcome.thread);
    }

    await this.#scheduleAlarm();

    return outcome;
  }

  // The person has to hold the lock of the message.
  public async saveTexts(draft: TextDraft, person: Editor): Promise<TextEditOutcome> {
    const version = this.#versions.readCurrentVersion();

    if (version === undefined) {
      return { error: 'UNKNOWN_BOARD' };
    }

    const catalogs = await this.#readCatalogs(version);

    if (!this.#room.hasTextLock(draft, person.id)) {
      return { error: 'LOCK_LOST' };
    }

    const outcome = this.#announceTexts(this.#textEdits.saveTexts(draft, person, catalogs));

    if ('edits' in outcome) {
      this.#room.endTextLock(draft.lockId);
    }

    return outcome;
  }

  public publishTexts(ids: readonly number[], person: Editor): TextEditOutcome {
    return this.#announceTexts(this.#textEdits.publishEdits(ids, person));
  }

  public listTexts(): readonly TextEdit[] {
    return this.#textEdits.listEdits();
  }

  public takeReport(report: PullRequestReport): TextEditOutcome {
    return this.#announceTexts(this.#textEdits.takeReport(report));
  }

  public dropText(id: number, person: Editor): TextEditOutcome {
    return this.#announceTexts(this.#textEdits.dropEdit(id, person));
  }

  // The list of projects asks a board from before the counts. An error inside of `blockConcurrencyWhile` resets
  // the board and closes its sockets, so a failed write leaves it first. The alarm then tries again.
  public async saveCounts(): Promise<void> {
    const [write] = await this.ctx.blockConcurrencyWhile(async () =>
      Promise.allSettled([this.#writeCounts()]),
    );

    if (write.status === 'rejected') {
      throw write.reason;
    }
  }

  // The board leaves the list last. So a deletion that breaks off before leaves a board that a person still sees,
  // and that a second deletion ends.
  public async delete(): Promise<void> {
    await this.ctx.blockConcurrencyWhile(async () => {
      // A board that never had a version is no board of its project.
      if (this.#versions.readCurrentVersion() !== undefined) {
        await saveBoardEnd(this.env.STORIES, this.#name);
      }

      await this.#openThreadCount.delete();
      await this.#unreadComments.save({});
      await deleteNewStates(this.env.STORIES, this.#name);
      this.#versions.expireVersions();
      this.#textEdits.deleteEdits();
      this.#threads.deleteThreads();
      this.#versionChanges.uses.deleteUses();
      await removeBoardFromList(this.env.STORIES, this.#name);
    });

    this.#lastUse.delete();
    this.#room.close();
    this.#shares.close();
    // A clean-up that breaks off starts again at this alarm.
    await this.#scheduleAlarm();
    await this.#deleteExpiredVersions();
  }

  // Opens a socket for a page or for a running share. The Worker passes the request on as it came.
  public override async fetch(request: Request): Promise<Response> {
    const identity = await verifyAccessToken(request);

    if (identity?.kind !== 'person') {
      return Response.json({ error: 'UNAUTHENTICATED' }, { status: UNAUTHORIZED });
    }

    if (new URL(request.url).pathname.endsWith(SHARE_PATH)) {
      const share = this.#shares.join(identity.expiresAt);

      // The share hears of the texts from before, and the pages hear that it runs.
      this.#announceTexts({ edits: this.#textEdits.listEdits() });

      return new Response(null, { status: SWITCHING_PROTOCOLS, webSocket: share });
    }

    const webSocket = this.#room.join(identity, {
      isShareRunning: !this.#shares.isEmpty(),
      textEdits: this.#textEdits.listEdits(),
      version: this.#versions.readCurrentVersion() ?? null,
    });

    this.#saveVisit(identity.person);
    this.#saveLastUse();
    await this.#scheduleAlarm();

    return new Response(null, { status: SWITCHING_PROTOCOLS, webSocket });
  }

  public override webSocketMessage(socket: WebSocket, frame: ArrayBuffer | string): void {
    if (this.#shares.has(socket)) {
      this.#takeShareReport(frame);
    } else {
      this.#room.receive(socket, frame);
    }
  }

  public override webSocketClose(socket: WebSocket): void {
    this.#leave(socket);
  }

  public override webSocketError(socket: WebSocket): void {
    this.#leave(socket);
  }

  public override async alarm(): Promise<void> {
    // A failure of R2 ends the jobs below, and the runtime tries them again six times at most.
    await this.ctx.storage.setAlarm(Date.now() + NEXT_TRY_MS);

    // So the last use is the end of a visit too.
    if (!this.#room.isEmpty()) {
      this.#saveLastUse();
    }

    this.#room.dropExpiredMembers();
    this.#room.dropSilentMembers();
    this.#room.dropExpiredTextLocks();

    if (this.#shares.dropEnded()) {
      this.#announceTexts({ edits: this.#textEdits.listEdits() });
    }

    this.#threads.deleteExpiredRequests();
    await this.#inUseMark.save(!this.#room.isEmpty());

    if (this.#hasNewCount()) {
      await this.saveCounts();
    }

    if ((this.#lastUse.readExpiry() ?? Infinity) <= Date.now()) {
      await this.delete();
    }

    await this.#deleteExpiredVersions();

    const next = this.#findNextAlarm();

    await (next === Infinity ? this.ctx.storage.deleteAlarm() : this.ctx.storage.setAlarm(next));
  }

  #leave(socket: WebSocket): void {
    if (this.#shares.has(socket)) {
      this.#shares.leave(socket);
      this.#announceTexts({ edits: this.#textEdits.listEdits() });
    } else {
      this.#room.leave(socket);
    }
  }

  #takeShareReport(frame: ArrayBuffer | string): void {
    const report = this.#shares.readReport(frame);

    if (report !== undefined) {
      this.#announceTexts(this.#textEdits.takeShareReport(report));
    }
  }

  async #writeCounts(): Promise<void> {
    if (this.#versions.readCurrentVersion() !== undefined) {
      await this.#openThreadCount.save(this.#threads.countOpenThreads());
      await this.#unreadComments.save(this.#threads.listUnreadItems(this.#name));
    }
  }

  async #publishAndList(
    id: string,
    publisher: Identity,
    publication: Publication,
  ): Promise<PublishOutcome> {
    const previousId = this.#versions.readCurrentVersion();
    const outcome = this.#versions.publishVersion(id);

    if (outcome !== 'published') {
      return outcome;
    }

    if (id !== previousId) {
      this.#room.announce({ id, type: 'version' });
    }

    this.#lastUse.save();
    await addBoardToList(this.env.STORIES, this.#name, { ...publication, publisher, version: id });

    return outcome;
  }

  // A comment that comes a second time is here already, also when somebody whom it mentions left since.
  async #refuseNewComment(draft: ReplyDraft, author: Author): Promise<ThreadFailure | undefined> {
    return this.#threads.hasRequest(draft, author) ? undefined : this.#refuseMentions(draft);
  }

  async #refuseMentions(
    { mentions }: CommentDraft,
    knownMentions: readonly Mention[] = [],
  ): Promise<ThreadFailure | undefined> {
    const known = findPersonMentions(knownMentions);

    const added = findPersonMentions(mentions).filter(
      ({ id, name }) => !known.some((mention) => mention.id === id && mention.name === name),
    );

    return (await hasPeople(this.env.STORIES, this.#name, added))
      ? undefined
      : { error: 'UNKNOWN_PERSON' };
  }

  #announceOutcome(outcome: ThreadOutcome): ThreadOutcome {
    if ('thread' in outcome) {
      this.#room.announceThread(outcome.thread);
    }

    return outcome;
  }

  #announceTexts(outcome: TextEditOutcome): TextEditOutcome {
    if ('edits' in outcome) {
      this.#shares.dropEnded();

      const message: ServerMessage = {
        edits: [...outcome.edits],
        isShareRunning: !this.#shares.isEmpty(),
        type: 'text-edits',
      };

      this.#room.announce(message);
      this.#shares.announce(message);
    }

    return outcome;
  }

  // The messages of every Storybook of the version. One without the plugin has none.
  async #readCatalogs(versionId: string): Promise<Catalogs> {
    const keys = this.#versions.listFileKeys(versionId, TEXTS_FILE);

    const files = await Promise.all(
      keys.map(async (key) => {
        const file = await this.env.STORIES.get(key);

        return CATALOGS.safeParse(await file?.json()).data ?? {};
      }),
    );

    return dropPrototype(Object.fromEntries(files.flatMap((catalogs) => Object.entries(catalogs))));
  }

  async #settleTexts(): Promise<void> {
    const version = this.#versions.readCurrentVersion();

    if (version === undefined || this.#textEdits.listEdits().length === 0) {
      return;
    }

    this.#announceTexts(this.#textEdits.settleEdits(await this.#readCatalogs(version)));
  }

  // Nobody waits for it, and the board opens without it too.
  #saveVisit(person: Person): void {
    if (this.#versions.readCurrentVersion() !== undefined) {
      this.ctx.waitUntil(savePersonVisit(this.env.STORIES, this.#name, person));
    }
  }

  // A board without a version has nothing to keep, such as a deleted one that somebody opens.
  #saveLastUse(): void {
    if (this.#versions.readCurrentVersion() !== undefined) {
      this.#lastUse.save();
    }
  }

  async #deleteExpiredVersions(): Promise<void> {
    await this.ctx.blockConcurrencyWhile(async () => this.#versions.deleteExpiredVersions());
  }

  // A board has one alarm for all jobs. An alarm that finds nothing to do sets the next one.
  async #scheduleAlarm(): Promise<void> {
    const next = this.#findNextAlarm();
    const current = await this.ctx.storage.getAlarm();

    if (next < (current ?? Infinity)) {
      await this.ctx.storage.setAlarm(next);
    }
  }

  #findNextAlarm(): number {
    return Math.min(
      this.#findNextRoomCheck(),
      this.#hasNewCount() ? Date.now() + COUNT_DELAY_MS : Infinity,
      this.#lastUse.readExpiry() ?? Infinity,
      this.#threads.readNextRequestExpiry() ?? Infinity,
      this.#versions.readNextVersionExpiry() ?? Infinity,
    );
  }

  #hasNewCount(): boolean {
    return (
      this.#versions.readCurrentVersion() !== undefined &&
      (this.#threads.countOpenThreads() !== this.#openThreadCount.saved ||
        !this.#unreadComments.isSaved(this.#threads.listUnreadItems(this.#name)))
    );
  }

  #findNextRoomCheck(): number {
    if (this.#inUseMark.isSet) {
      return Date.now() + ROOM_CHECK_MS;
    }

    return this.#room.isEmpty() ? Infinity : Date.now() + ARRIVAL_DELAY_MS;
  }
}
