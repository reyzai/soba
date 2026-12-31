import path from 'node:path';
import { env } from 'node:process';

function listFolders(folder: string): string[] {
  const parent = path.dirname(folder);

  return parent === folder ? [folder] : [folder, ...listFolders(parent)];
}

// The keys of Soba itself. The code of a product has no use for them.
const KEY = /^(?:CF_ACCESS_CLIENT_(?:ID|SECRET)|CLOUDFLARE_API_TOKEN)$/u;

// The programs of the packages of an app come first, as each package manager does it for a script.
export function toAppEnvironment(app: string): NodeJS.ProcessEnv {
  const programs = listFolders(app).map((folder) => path.join(folder, 'node_modules/.bin'));

  return {
    ...Object.fromEntries(Object.entries(env).filter(([name]) => !KEY.test(name))),
    PATH: [...programs, env['PATH']].join(path.delimiter),
  };
}
