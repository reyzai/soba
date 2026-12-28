import { CONFIG_FILE } from '@soba/config';
import { parse } from 'jsonc-parser';
import { createHash } from 'node:crypto';
import { cp, mkdtempDisposable, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';

import { toBranchBoard } from '#server/branch-board.ts';
import { PACKAGE_FOLDER } from '#share/package-folder.ts';

import type { DashboardSettings } from './dashboard-settings.ts';
import type { TeamServer } from './team-server.ts';

import { CACHE, installWrangler, runWrangler, WRANGLER } from './wrangler.ts';

const CLIENT = path.join(PACKAGE_FOLDER, 'dist/client');
const WORKER = path.join(PACKAGE_FOLDER, 'dist/worker/server.js');

// The settings that a person would copy for a deployment by hand. One file says how the Worker runs.
const EXAMPLE = path.join(PACKAGE_FOLDER, 'wrangler.example.jsonc');

const SETTINGS = z.looseObject({
  assets: z.looseObject({}),
  r2_buckets: z.tuple([z.looseObject({})]),
});

interface Deployment {
  // The audience tag of the Access application.
  readonly audience: string;
  readonly bucket: string;
  readonly config: string;
  readonly defaultBranch: string;
  readonly server: TeamServer;
  readonly worker: string;
}

interface Surroundings {
  readonly client: string;
  readonly kept: DashboardSettings;
  readonly main: string;
}

async function toSettings(
  { audience, bucket, defaultBranch, server, worker }: Deployment,
  { client, kept, main }: Surroundings,
): Promise<string> {
  const {
    $schema: _schema,
    // Wrangler takes a host away from its owner without a question when no person sits at a terminal.
    routes: _routes,
    ...example
  } = SETTINGS.parse(parse(await readFile(EXAMPLE, 'utf-8')));

  const [bucketSettings] = example.r2_buckets;

  const settings = {
    ...example,
    ...kept,
    account_id: server.accountId,
    assets: { ...example.assets, directory: client },
    main,
    name: worker,
    r2_buckets: [{ ...bucketSettings, bucket_name: bucket }],
    vars: {
      ACCESS_AUDIENCE: audience,
      ACCESS_TEAM_DOMAIN: `https://${server.teamDomain}`,
      BASELINE_BOARD: toBranchBoard(defaultBranch),
      BOARD_ORIGIN: server.address,
    },
  };

  // Cloudflare answers `null` for a setting without a value, and Wrangler refuses it.
  return JSON.stringify(
    settings,
    (_name, value: z.core.util.JSONType | undefined) => value ?? undefined,
  );
}

async function listFiles(folder: string): Promise<string[]> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });

  return entries
    .flatMap((entry) => (entry.isFile() ? path.join(entry.parentPath, entry.name) : []))
    .toSorted();
}

// Two deployments with one hash do the same, so the second one is not necessary.
export async function hashDeployment(deployment: Deployment): Promise<string> {
  const [clientFiles, settings] = await Promise.all([
    listFiles(CLIENT),
    // Another computer has the files in another folder, and the dashboard has the settings that stay.
    toSettings(deployment, { client: '', kept: {}, main: '' }),
  ]);

  const files = [...clientFiles, WORKER];
  const contents = await Promise.all(files.map(async (file) => readFile(file)));
  const hash = createHash('sha256').update(WRANGLER).update(settings).update(deployment.config);

  for (const [index, file] of files.entries()) {
    hash.update(path.relative(PACKAGE_FOLDER, file)).update(contents[index] ?? '');
  }

  return hash.digest('hex');
}

export async function deployWorker(
  token: string,
  deployment: Deployment,
  kept: DashboardSettings,
): Promise<void> {
  process.stderr.write(
    `Deploying with ${WRANGLER}. The first time, npm downloads it, which can take a minute.\n`,
  );

  await installWrangler();

  // The settings of Wrangler in a project say nothing about this deployment, so it runs outside of it.
  await using folder = await mkdtempDisposable(path.join(CACHE, 'deploy-'));
  const client = path.join(folder.path, 'client');
  const settings = path.join(folder.path, 'wrangler.json');

  await cp(CLIENT, client, { recursive: true });
  await writeFile(path.join(client, CONFIG_FILE), deployment.config);
  await writeFile(settings, await toSettings(deployment, { client, kept, main: WORKER }));

  const tag = await hashDeployment(deployment);

  await runWrangler(
    token,
    ['deploy', '--no-bundle', '--config', settings, '--tag', tag],
    folder.path,
  );
}
