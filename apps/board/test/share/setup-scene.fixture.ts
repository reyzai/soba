import path from 'node:path';
import { test } from 'vitest';

import { CloudflareAccount } from './cloudflare-account.fixture.ts';
import { CloudflareNetwork } from './cloudflare-network.fixture.ts';
import { SobaPackage } from './soba-package.fixture.ts';
import { TeamProject } from './team-project.fixture.ts';

export const HOST = 'design.example.com';
export const PAGES_HOST = 'pages.design.example.com';
export const NAME = 'soba-design-example-com';
export const TITLE = 'Soba design.example.com';

export const SETUP = ['setup', '--server', `https://${HOST}`, '--allow', 'example.com', '--yes'];

// Each test has an account of its own, so several tests run at once.
export const it = test
  .extend('boardFolder', { scope: 'file' }, () => path.resolve(import.meta.dirname, '../..'))
  .extend('soba', { scope: 'file' }, async ({ boardFolder }, { onCleanup }) => {
    const soba = await SobaPackage.build(boardFolder);

    onCleanup(async () => soba.remove());

    return soba;
  })
  .extend('account', () => new CloudflareAccount())
  .extend('network', async ({ account }, { onCleanup }) => {
    const network = await CloudflareNetwork.start(account);

    onCleanup(async () => network.close());

    return network;
  })
  .extend('project', async ({ network, soba }, { onCleanup }) => {
    const project = await TeamProject.create(soba, network);

    onCleanup(async () => project.remove());

    return project;
  });
