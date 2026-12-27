import { env as deployment } from 'cloudflare:workers';

import { boardApp } from '#server/board-app.ts';
import { pagesApp } from '#server/pages-app.ts';

const MISDIRECTED_REQUEST = 421;

const { host, protocol } = new URL(deployment.BOARD_ORIGIN);

// The client and the pages find each other by this same rule, so no setting can part them.
const PAGES_ORIGIN = `${protocol}//pages.${host}`;

export const app = {
  fetch: async (request, env, context): Promise<Response> => {
    const { origin } = new URL(request.url);

    if (origin === env.BOARD_ORIGIN) {
      return boardApp.fetch(request, env, context);
    }

    if (origin === PAGES_ORIGIN) {
      return pagesApp.fetch(request, env, context);
    }

    return Response.json({ error: 'UNKNOWN_HOST' }, { status: MISDIRECTED_REQUEST });
  },
} satisfies ExportedHandler<Env>;
