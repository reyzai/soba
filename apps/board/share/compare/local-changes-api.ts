import type { IncomingMessage, ServerResponse } from 'node:http';

import { Hono } from 'hono';

import type { GuardEnv } from '#server/request-guards.ts';

import { SEEN_PAGES } from '#server/page-uses.ts';
import { readBody } from '#server/read-body.ts';
import { refuseOtherPages, requireJson } from '#server/request-guards.ts';
import { answerWithApp } from '#share/answer-with-app.ts';
import {
  CHANGE_SCOPE,
  CHANGES_PATH,
  PAGE_USES_PATH,
  VISIT,
  VISITS_PATH,
} from '#src/change-scope.ts';

import type { ChangedStates } from './changed-states.ts';
import type { BoardMoments } from './moments.ts';

const NO_CONTENT = 204;
const BAD_REQUEST = 400;
const NOT_FOUND = 404;

// What changed on the board of this computer, for its page.
export class LocalChangesApi {
  readonly #app: Hono<GuardEnv>;
  readonly #moments: BoardMoments;

  public constructor(changes: ChangedStates, moments: BoardMoments) {
    this.#moments = moments;

    this.#app = new Hono<GuardEnv>()
      .use(refuseOtherPages, requireJson)
      .get(CHANGES_PATH, async (context) => context.json({ scopes: await changes.listScopes() }))
      .get(`${CHANGES_PATH}/:scope`, (context) => {
        const { data: scope } = CHANGE_SCOPE.safeParse(context.req.param('scope'));

        return scope === undefined
          ? context.json({ error: 'UNKNOWN_SCOPE' }, NOT_FOUND)
          : context.json(changes.read(scope));
      })
      .post(PAGE_USES_PATH, async (context) => {
        const body = await readBody(context, SEEN_PAGES);

        if (body === undefined) {
          return context.json({ error: 'INVALID_INPUT' }, BAD_REQUEST);
        }

        await changes.addPages(body.pages);

        return context.body(null, NO_CONTENT);
      })
      .post(VISITS_PATH, async (context) => {
        const visit = await readBody(context, VISIT);

        if (visit === undefined) {
          return context.json({ error: 'INVALID_VISIT' }, BAD_REQUEST);
        }

        if (visit.isOpen) {
          moments.startVisit();
        } else {
          moments.endVisit();
        }

        return context.body(null, NO_CONTENT);
      });
  }

  public answer(request: IncomingMessage, response: ServerResponse): void {
    answerWithApp(this.#app, request, response);
  }

  // The last board can close without a word.
  public endVisit(): void {
    this.#moments.endVisit();
  }
}
