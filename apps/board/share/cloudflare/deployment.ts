import { CONFIG_FILE } from '@soba/config';
import { parse } from 'jsonc-parser';
import { createHash } from 'node:crypto';
import { cp, mkdtempDisposable, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { z } from 'zod';

import packageJson from '#package.json' with { type: 'json' };
import { toBranchBoard } from '#server/branch-board.ts';
import { PACKAGE_FOLDER } from '#share/package-folder.ts';
import { runProgram } from '#share/run-program.ts';

import type { TeamServer } from './team-server.ts';

const CLIENT = path.join(PACKAGE_FOLDER, 'dist/client');
const WORKER = path.join(PACKAGE_FOLDER, 'dist/worker/server.js');

// The settings that a person would copy for a deployment by hand. One file says how the Worker runs.
const EXAMPLE = path.join(PACKAGE_FOLDER, 'wrangler.example.jsonc');
const WRANGLER = `wrangler@${packageJson.devDependencies.wrangler}`;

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

async function toSettings(
  { audience, bucket, defaultBranch, server, worker }: Deployment,
  { client, main }: { readonly client: string; readonly main: string },
): Promise<string> {
  const {
    $schema: _schema,
    // Wrangler takes a host away from its owner without a question when no person sits at a terminal.
    routes: _routes,
    ...example
  } = SETTINGS.parse(parse(await readFile(EXAMPLE, 'utf-8')));

  const [bucketSettings] = example.r2_buckets;

  return JSON.stringify({
    ...example,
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
  });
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
    // Another computer has the files in another folder.
    toSettings(deployment, { client: '', main: '' }),
  ]);

  const files = [...clientFiles, WORKER];
  const contents = await Promise.all(files.map(async (file) => readFile(file)));
  const hash = createHash('sha256').update(WRANGLER).update(settings).update(deployment.config);

  for (const [index, file] of files.entries()) {
    hash.update(path.relative(PACKAGE_FOLDER, file)).update(contents[index] ?? '');
  }

  return hash.digest('hex');
}

export async function deployWorker(token: string, deployment: Deployment): Promise<void> {
  // The settings of Wrangler or npm in a project say nothing about this deployment, so it runs outside of it.
  await using folder = await mkdtempDisposable(path.join(tmpdir(), 'soba-deploy-'));
  const client = path.join(folder.path, 'client');
  const settings = path.join(folder.path, 'wrangler.json');

  await cp(CLIENT, client, { recursive: true });
  await writeFile(path.join(client, CONFIG_FILE), deployment.config);
  await writeFile(settings, await toSettings(deployment, { client, main: WORKER }));

  const tag = await hashDeployment(deployment);

  process.stderr.write(
    `Deploying with ${WRANGLER}. The first time, npx downloads it, which can take a minute.\n`,
  );

  await runProgram(
    'npx',
    ['--yes', WRANGLER, 'deploy', '--no-bundle', '--config', settings, '--tag', tag],
    {
      cwd: folder.path,
      env: {
        CLOUDFLARE_API_TOKEN: token,
        // Each of these leads Wrangler to another place, account or Worker.
        CLOUDFLARE_API_BASE_URL: undefined,
        CLOUDFLARE_API_KEY: undefined,
        CLOUDFLARE_EMAIL: undefined,
        CLOUDFLARE_ENV: undefined,
        WRANGLER_HIDE_BANNER: 'true',
        WRANGLER_SEND_METRICS: 'false',
        WRANGLER_WRITE_LOGS: 'false',
        // A package manager that runs this command hands its own settings to npm, which names each one it does not know.
        npm_config_loglevel: 'error',
      },
    },
  );
}
