import { describe, expect, it } from 'vitest';

import type { TextChange } from './page-edits.ts';

import { toPageEdits } from './page-edits.ts';

const INVITE: TextChange = {
  catalog: 'apps/web',
  from: 'Invite',
  key: 'invite',
  locale: 'en',
  path: ['invite'],
  placeholders: [],
  to: 'Ask',
};

const COUNT: TextChange = {
  ...INVITE,
  from: '{count} invite',
  key: 'count',
  path: ['count', 'one'],
  placeholders: [{ isTag: false, text: '{count}' }],
  to: '{count} person',
};

describe('the new texts of a page', () => {
  it('are those of its language, with the forms of a message together', () => {
    const many = {
      ...COUNT,
      from: '{count} invites',
      path: ['count', 'other'],
      to: '{count} people',
    };

    const turkish = { ...INVITE, from: 'Davet et', locale: 'tr', to: 'Çağır' };

    expect(toPageEdits([INVITE, turkish, COUNT, many], 'en')).toStrictEqual([
      {
        catalog: 'apps/web',
        key: 'invite',
        texts: [{ from: 'Invite', placeholders: [], to: 'Ask' }],
      },
      {
        catalog: 'apps/web',
        key: 'count',
        texts: [
          { from: '{count} invite', placeholders: COUNT.placeholders, to: '{count} person' },
          { from: '{count} invites', placeholders: COUNT.placeholders, to: '{count} people' },
        ],
      },
    ]);
  });

  it('take the last text of each place', () => {
    expect(toPageEdits([INVITE, { ...INVITE, to: 'Bring in' }], 'en')).toMatchObject([
      { texts: [{ from: 'Invite', to: 'Bring in' }] },
    ]);
  });

  it('leave out a text that lost a variable', () => {
    expect(toPageEdits([COUNT, { ...COUNT, to: 'people' }], 'en')).toMatchObject([
      { texts: [{ to: '{count} person' }] },
    ]);
  });
});
