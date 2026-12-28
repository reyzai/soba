import type { HonoRequest, MiddlewareHandler } from 'hono';

import { defineMiddleware } from 'hono/handler';

import type { PublicPerson, Requester } from '#server/identity.ts';

const FORBIDDEN = 403;
const UNSUPPORTED_MEDIA_TYPE = 415;

// What the guards need of a server. The Worker is one, and the board on a computer is the other.
export interface GuardEnv {
  readonly Bindings: { readonly BOARD_ORIGIN: string };
  readonly Variables: {
    identity: Requester;
    // Set only behind `requirePersonInBrowser`.
    person: PublicPerson;
  };
}

/*
 * A browser names the page behind a request in one of these headers or in both, and no page can drop
 * them. A tool sends neither. The holder of a token can send whatever they like, so this tells a
 * tool that says so from a page, and it proves nothing about a person who hides their tool.
 */
export function isFromBrowser(request: HonoRequest): boolean {
  return request.header('origin') !== undefined || request.header('sec-fetch-site') !== undefined;
}

/*
 * The hostname of the pages is the same site as the board, so a request of a story carries the
 * cookie of its viewer. The browser names the page that sends a request in these two headers, and
 * no page can change them. A tool sends neither, and it holds a token of its own.
 */
export function isFromOtherPage(headers: Headers, boardOrigin: string): boolean {
  const origin = headers.get('origin') ?? boardOrigin;
  const site = headers.get('sec-fetch-site') ?? 'same-origin';

  return origin !== boardOrigin || site !== 'same-origin';
}

export const refuseOtherPages: MiddlewareHandler<GuardEnv> = defineMiddleware<GuardEnv>(
  async (context, next) => {
    if (isFromOtherPage(context.req.raw.headers, context.env.BOARD_ORIGIN)) {
      return context.json({ error: 'FORBIDDEN' }, FORBIDDEN);
    }

    return next();
  },
);

/*
 * A browser sends a POST with a plain body to another site without asking it first. It asks before
 * it sends JSON, and before every PUT, which here carries a file. This server then allows nothing.
 */
export const requireJson: MiddlewareHandler<GuardEnv> = defineMiddleware<GuardEnv>(
  async (context, next) => {
    const { body, method } = context.req.raw;
    const hasBody = body !== null && context.req.header('content-length') !== '0';
    const type = context.req.header('content-type')?.split(';', 1)[0]?.trim().toLowerCase();

    if (method !== 'PUT' && hasBody && type !== 'application/json') {
      return context.json({ error: 'JSON_REQUIRED' }, UNSUPPORTED_MEDIA_TYPE);
    }

    return next();
  },
);

// A page of a story carries the cookie of its viewer, and it can never look like a tool.
export const requirePersonWithTool: MiddlewareHandler<GuardEnv> = defineMiddleware<GuardEnv>(
  async (context, next) => {
    if (context.var.identity.kind === 'ci' || isFromBrowser(context.req)) {
      return context.json({ error: 'FORBIDDEN' }, FORBIDDEN);
    }

    return next();
  },
);

export const requirePersonInBrowser: MiddlewareHandler<GuardEnv> = defineMiddleware<GuardEnv>(
  async (context, next) => {
    const { identity } = context.var;

    if (identity.kind === 'ci' || !isFromBrowser(context.req)) {
      return context.json({ error: 'FORBIDDEN' }, FORBIDDEN);
    }

    context.set('person', identity.person);

    return next();
  },
);
