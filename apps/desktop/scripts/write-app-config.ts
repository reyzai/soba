// Writes the servers and the sizes of the team where the build of the app takes them. The argument is the
// file with the settings of the team.
import { parseConfig } from '@soba/config';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { argv } from 'node:process';
import { fileURLToPath } from 'node:url';

import { toAppConfig } from './to-app-config.ts';

const OUTPUT = fileURLToPath(new URL('../src-tauri/gen/team.conf.json', import.meta.url));

const [file = ''] = argv.slice(2);
const config = parseConfig(await readFile(file, 'utf-8'));

await mkdir(path.dirname(OUTPUT), { recursive: true });
await writeFile(OUTPUT, `${JSON.stringify(toAppConfig(config), null, 2)}\n`);
