import path from 'node:path';
import { z } from 'zod';

// The addon in a project that installed it. A project can also give the folder of the package.
const INSTALLED = /(?:^|[/\\])@(?:reyzai[/\\]soba-|soba[/\\])bridge$/u;

const FOLDER = path.join(import.meta.dirname, '..');

const ADDON = z.union([
  z.string().transform((name) => ({ name })),
  z.looseObject({ name: z.string(), options: z.looseObject({}).optional() }),
]);

const CONFIG = z.looseObject({ addons: z.array(ADDON).default([]) });

const MAIN = z.union([z.object({ default: CONFIG }).transform((main) => main.default), CONFIG]);

type Addon = z.infer<typeof ADDON>;

function isInstalled({ name }: Addon): boolean {
  return INSTALLED.test(name);
}

// The options of the project stay. Its own copy of the addon can be older than the board, so this one takes its place.
function addBridge(addons: readonly Addon[]): Addon[] {
  return [
    ...addons.filter((addon) => !isInstalled(addon)),
    { ...addons.find((addon) => isInstalled(addon)), name: FOLDER },
  ];
}

const main = new URL(import.meta.url).searchParams.get('main') ?? '';
const { addons, ...settings } = MAIN.parse({ ...(await import(main)) });
const config = { ...settings, addons: addBridge(addons) };

export default config;
