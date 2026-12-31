import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { LIVE_BOARD, ShopProject, toLink } from '#test/share/shop-project.fixture.ts';

const START_TIMEOUT_MS = 60_000;
const STATE = 'shop/shop-cart--empty';
const PLACE = { screen: 'Shop / Cart', state: 'Empty' };
const PICTURE = Buffer.from('a picture').toString('base64');

let project: ShopProject;

function toTeamLink(): string {
  return toLink(`${project.edge.address}/?board=${encodeURIComponent(LIVE_BOARD)}`, PLACE);
}

beforeAll(async () => {
  project = await ShopProject.start();
}, START_TIMEOUT_MS);

afterAll(async () => {
  await project.close();
});

describe('open_in_soba', () => {
  it('opens a state of the board on this computer in the app', async () => {
    const link = toLink(project.boardAddress, PLACE);

    await project.withMacApp({ type: 'opened' }, async ({ requests }) => {
      expect(await project.agent.readJson('open_in_soba', { stateId: STATE })).toStrictEqual({
        link,
        opened: true,
      });

      expect(requests).toStrictEqual([{ type: 'open', view: link }]);
    });
  });

  it('opens several states together, each one once and in the order of the agent', async () => {
    const other = 'shop/account-orders--no-orders';

    const query = new URLSearchParams([
      ['states', other],
      ['states', STATE],
    ]);

    await project.withMacApp({ type: 'opened' }, async ({ requests }) => {
      await project.agent.readJson('open_in_soba', { stateIds: [other, STATE, other] });

      expect(requests).toStrictEqual([
        { type: 'open', view: `${project.boardAddress}#${query.toString()}` },
      ]);
    });
  });

  it('names each state that the board does not have', async () => {
    const failure = await project.agent.readFailure('open_in_soba', {
      stateIds: [STATE, 'shop/gone--one', 'shop/gone--two'],
    });

    expect(failure).toContain('shop/gone--one, shop/gone--two');
  });

  it('opens a state of the board of the team', async () => {
    await project.withMacApp({ type: 'opened' }, async ({ requests }) => {
      await project.agent.readJson('open_in_soba', { board: 'team', stateId: STATE });

      expect(requests).toStrictEqual([{ type: 'open', view: toTeamLink() }]);
    });
  });

  it('starts an app that is closed', async () => {
    const requests = await project.withClosedMacApp(async () => {
      await project.agent.readJson('open_in_soba', { stateId: STATE });
    });

    expect(requests).toHaveLength(1);
  });

  it('gives the link when the app does not have the server', async () => {
    await project.withMacApp({ reason: 'unknownServer', type: 'failed' }, async () => {
      const failure = await project.agent.readFailure('open_in_soba', {
        board: 'team',
        stateId: STATE,
      });

      expect(failure).toContain('The person adds it in the app.');
      expect(failure).toContain(toTeamLink());
    });
  });
});

describe('take_screenshot', () => {
  it('gives the picture of the app, of a page of the board of the team', async () => {
    const answer = { data: PICTURE, error: null, pressError: 'No button', type: 'picture' };

    await project.withMacApp(answer, async ({ requests }) => {
      const { content } = await project.agent.callTool('take_screenshot', {
        board: 'team',
        locale: 'de',
        screenSize: 'phone',
        stateId: STATE,
        theme: 'dark',
      });

      expect(content).toStrictEqual([
        { text: JSON.stringify({ error: null, pressError: 'No button' }), type: 'text' },
        { data: PICTURE, mimeType: 'image/png', type: 'image' },
      ]);

      expect(requests).toMatchObject([
        { height: 844, theme: 'dark', type: 'takePicture', width: 390 },
      ]);

      expect(requests[0]).toHaveProperty(
        'page',
        expect.stringMatching(
          /^https?:\/\/pages\..+\/shop\/iframe\.html\?viewMode=story&id=shop-cart--empty&globals=theme:dark;locale:de$/u,
        ),
      );
    });
  });

  it('tells the person to sign in, and opens no other browser for a team', async () => {
    await project.withMacApp({ reason: 'signedOut', type: 'failed' }, async () => {
      expect(
        await project.agent.readFailure('take_screenshot', { board: 'team', stateId: STATE }),
      ).toContain('signs in');
    });
  });

  it('asks for the app when it is closed', async () => {
    expect(
      await project.agent.readFailure('take_screenshot', { board: 'team', stateId: STATE }),
    ).toContain('Open the Mac app of Soba first.');
  });
});

describe('search_board', () => {
  it('reads the board of the team while no board runs on this computer', async () => {
    await project.withClosedBoard(async (agent) => {
      const answer = await agent.readJson('search_board', { board: 'team', query: 'cart empty' });

      expect(answer).toStrictEqual({
        missingStorybooks: [],
        nextCursor: null,
        results: [
          {
            file: null,
            id: STATE,
            link: toTeamLink(),
            name: 'Empty',
            page: 'Shop / Cart',
            type: 'state',
          },
        ],
      });
    });
  });

  it('finds the flows of the board of the team', async () => {
    expect(
      await project.agent.readJson('search_board', { board: 'team', query: 'lamp' }),
    ).toMatchObject({ results: [{ name: 'Buy a lamp', type: 'flow' }] });
  });
});
