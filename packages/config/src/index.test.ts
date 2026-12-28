import type { z } from 'zod';

import { describe, expect, it } from 'vitest';

import { CLIENT_CONFIG, parseConfig, SERVER_ADDRESS } from './index.ts';
import serverAddresses from './server-addresses.fixture.json' with { type: 'json' };

type Settings = Readonly<Record<string, z.core.util.JSONType>>;

const STORYBOOK = { app: '../shop', prefix: 'shop' };

const SERVER = 'https://design.example.com';
const PHONE = { height: 844, label: 'Phone', value: 'phone', width: 390 };

function parse(settings: Settings): ReturnType<typeof parseConfig> {
  return parseConfig(JSON.stringify({ storybooks: [STORYBOOK], ...settings }));
}

function readProblems(settings: Settings): readonly string[] {
  try {
    parse(settings);
  } catch (error) {
    return String(error).split('\n');
  }

  return [];
}

it('needs only the Storybooks of the team', () => {
  expect(parse({})).toStrictEqual({
    commands: {
      publish: 'soba share',
      start: 'soba start',
      texts: 'soba texts',
    },
    defaultBranch: 'main',
    locales: ['en'],
    name: 'Soba',
    pageIcons: {},
    properNames: [],
    storybooks: [{ ...STORYBOOK, build: ['storybook', 'build'] }],
    viewports: [
      { fillsWindow: true, height: 1000, label: 'Desktop', value: 'desktop', width: 1440 },
      { fillsWindow: false, height: 1112, label: 'Tablet', value: 'tablet', width: 834 },
      { fillsWindow: false, height: 844, label: 'Phone', value: 'phone', width: 390 },
    ],
  });
});

it('reads its own result again, so the server can give it to the board', () => {
  const config = parse({
    server: { address: SERVER },
    texts: { messageFolders: ['shop/messages'] },
  });

  expect(parseConfig(JSON.stringify(config))).toStrictEqual(config);
});

it('takes the ID and the symbol of a project', () => {
  const { project, symbol } = parse({ project: 'press-kit-2', symbol: 'cart.fill' });

  expect({ project, symbol }).toStrictEqual({ project: 'press-kit-2', symbol: 'cart.fill' });
});

// The Mac app has the same rule in Rust, and its test reads the same file.
it('takes only the address of one host for a server', () => {
  const { allowed, refused } = serverAddresses;

  expect(
    [...allowed, ...refused].filter((address) => SERVER_ADDRESS.safeParse(address).success),
  ).toStrictEqual(allowed);
});

it('gives the client no server, no folder and no command of the build', () => {
  const settings = parse({
    flows: '../shop/flows.json',
    server: { address: SERVER },
    texts: { install: ['npm', 'ci'], messageFolders: ['shop/messages'] },
  });

  const { storybooks, texts, ...rest } = CLIENT_CONFIG.parse(settings);

  expect({ storybooks, texts }).toStrictEqual({ storybooks: [{ prefix: 'shop' }], texts: {} });

  expect(Object.keys(rest).toSorted()).toStrictEqual([
    'commands',
    'defaultBranch',
    'locales',
    'name',
    'pageIcons',
    'properNames',
    'viewports',
  ]);
});

describe('A wrong setting', () => {
  it.each([
    ['storybooks[0].prefix', { storybooks: [{ ...STORYBOOK, prefix: '/shop' }] }],
    ['storybooks[1].prefix', { storybooks: [STORYBOOK, STORYBOOK] }],
    ['storybooks[0]', { storybooks: [] }],
    ['storybooks[0].build[0]', { storybooks: [{ ...STORYBOOK, build: [] }] }],
    ['locales[1]', { locales: ['en', 'de;theme:dark'] }],
    ['locales[1]', { locales: ['en', 'en'] }],
    ['pageIcons["Shop / Cart"]', { pageIcons: { 'Shop / Cart': '"/><script>' } }],
    ['viewports[0].width', { viewports: [{ ...PHONE, width: 100 }] }],
    ['viewports[1].value', { viewports: [PHONE, PHONE] }],
    ['viewports[0].value', { viewports: [{ ...PHONE, value: 'my phone' }] }],
    ['appDownloadUrl', { appDownloadUrl: 'http://example.com/soba' }],
    ['appDownloadUrl', { appDownloadUrl: 'soba://example.com' }],
    ['server.address', { server: { address: 'https://design.example.com/boards' } }],
    ['texts.messageFolders', { texts: {} }],
    ['project', { project: 'Shop' }],
    ['project', { project: '../shop' }],
    // Letters of another alphabet that look like `shop`.
    ['project', { project: 'ѕһор' }],
    ['project', { project: 'shop-' }],
    ['project', { project: 'a-project-id-of-more-than-forty-characters' }],
    // The name of a board without a project starts with one of them.
    ['project', { project: 'branch' }],
    ['project', { project: 'live' }],
    ['symbol', { symbol: 'cart fill' }],
  ])('is named in the message: %s', (field, settings) => {
    expect(readProblems(settings)).toContain(`  → at ${field}`);
  });

  it('is also a name that Soba does not know', () => {
    expect(() => parse({ viewport: [] })).toThrow('"viewport"');
  });
});

it('says that a file is not JSON', () => {
  expect(() => parseConfig('{ "name": "Shop" ')).toThrow('soba.config.json is not valid JSON.');
});
