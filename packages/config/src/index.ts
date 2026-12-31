import { z } from 'zod';

export const CONFIG_FILE = 'soba.config.json';

// The board on the computer of a person. The Mac app looks for it here.
export const LOCAL_PORT = 6013;

// How a person runs a command of Soba. The package `soba` on npm belongs to somebody else. With `latest`, npm looks for a
// newer version each time, so nobody updates one in a project.
export const SOBA_COMMAND = 'npx -y @reyzai/soba@latest';

const SMALLEST_SIDE = 320;
const LARGEST_WIDTH = 2560;

// No page gets higher than this, also when it grows with its card or loads more at its end.
export const MAX_PAGE_HEIGHT = 6000;

// The smallest and the largest size of a page.
export const PAGE_LIMITS = {
  height: [SMALLEST_SIDE, MAX_PAGE_HEIGHT],
  width: [SMALLEST_SIDE, LARGEST_WIDTH],
} as const;

const TEXT = z.string().min(1);

// Git allows neither of them in the name of a branch.
const BRANCH = z.string().regex(/^[^\s\\]+$/u, 'Write the name of a git branch.');

// A token of a person travels to the server, so only one on this computer goes without TLS.
export const SERVER_ADDRESS = z
  .string()
  .regex(
    /^(?:https:\/\/[\da-z](?:[\da-z-]*[\da-z])?(?:\.[\da-z](?:[\da-z-]*[\da-z])?)*|http:\/\/(?:127\.0\.0\.1|localhost))(?::\d+)?$/u,
    'Write the server as https://<host>, with nothing behind it.',
  );

function refuseRepeats<Item>(
  readName: (item: Item) => string,
  ...field: readonly string[]
): (context: z.core.ParsePayload<readonly Item[]>) => void {
  return ({ issues, value: items }) => {
    const names = items.map((item) => readName(item));

    for (const [index, name] of names.entries()) {
      if (names.indexOf(name) < index) {
        issues.push({
          code: 'custom',
          input: name,
          message: `"${name}" stands twice.`,
          path: [index, ...field],
        });
      }
    }
  };
}

// The code goes into the address of each page.
const LOCALE = z
  .string()
  .regex(
    /^[A-Za-z]{2,3}(?:-[A-Za-z]{4})?(?:-(?:[A-Za-z]{2}|\d{3}))?$/u,
    'Write a language code, such as en or pt-BR.',
  );

// The name goes to the Mac app, which draws the symbol.
export const SYMBOL = z
  .string()
  .regex(/^[\da-z]+(?:\.[\da-z]+)*$/u, 'Write the name of an SF Symbol, such as cart.fill.');

// The ID stands in the address and the storage of each board of the project. The name of a board without a
// project starts with `branch` or `live`, so no project has one of them.
export const PROJECT_ID = z
  .string()
  .regex(
    /^(?!(?:branch|live)$)[a-z](?:[\da-z-]{0,38}[\da-z])?$/u,
    'Use up to 40 small letters, digits and hyphens, such as shop. The words branch and live are taken.',
  );

const SERVER = z
  .strictObject({
    address: SERVER_ADDRESS.meta({
      description: 'Where people share their boards, such as https://design.example.com.',
    }),
    name: TEXT.optional().meta({
      description:
        'The name in the server list of the Mac app. Without it, the host of the `address`.',
    }),
  })
  .meta({ description: 'The server of the team. Without it, each board is only on its computer.' });

const STORYBOOK = z
  .strictObject({
    app: TEXT.meta({
      description:
        'The folder that has the Storybook, from the folder of this file. The other paths start here.',
    }),
    build: z.tuple([TEXT], TEXT).default(['storybook', 'build']).meta({
      description:
        'The program and its arguments that build the Storybook. It runs in `app`, and gets the folder of the result in `SBCONFIG_OUTPUT_DIR`, which Storybook reads itself.',
    }),
    prefix: z
      .string()
      .regex(/^[a-z][\da-z-]*$/u, 'Use small letters, digits and hyphens.')
      .meta({ description: 'The first part of the path of its pages.' }),
    sources: z.tuple([TEXT], TEXT).optional().meta({
      description:
        'The files that a build reads, as folders or other path patterns of Git, such as "." and ":!*.md". Without it, each file of the repository.',
    }),
  })
  .meta({ id: 'storybook' });

const VIEWPORT = z
  .strictObject({
    fillsWindow: z.boolean().default(false).meta({
      description:
        'In the full view, whether the page fills the window. Any other keeps its width.',
    }),
    height: z.int().min(PAGE_LIMITS.height[0]).max(PAGE_LIMITS.height[1]),
    label: TEXT,
    value: z
      .string()
      .regex(/^[a-z]+$/u, 'Use small letters alone.')
      .meta({ description: 'The name in links and in the views that people saved.' }),
    width: z.int().min(PAGE_LIMITS.width[0]).max(PAGE_LIMITS.width[1]),
  })
  .meta({ id: 'viewport' });

const COMMANDS = z.strictObject({
  publish: TEXT.default(`${SOBA_COMMAND} share`),
  start: TEXT.default(`${SOBA_COMMAND} start`),
  texts: TEXT.default(`${SOBA_COMMAND} texts`),
});

const TEXTS = z.strictObject({
  branch: BRANCH.default('soba/texts').meta({ description: 'The branch of the pull request.' }),
  install: z.array(TEXT).default([]).meta({
    description:
      'The program and its arguments that install the packages in a new checkout, for the git hooks.',
  }),
  installHint: TEXT.optional().meta({
    description: 'What a person can try when the packages do not install.',
  }),
  messageFolders: z.array(TEXT).min(1).meta({
    description: 'The folders that may get new texts, from the root of the repository.',
  }),
  title: TEXT.default('Take the new texts from the board').meta({
    description: 'The title of the commit and of the pull request.',
  }),
});

// The settings of a team. The board shows nothing that names the team or its product from anywhere else.
export const CONFIG = z.strictObject({
  $schema: z.string().optional(),
  appDownloadUrl: z
    .url({ protocol: /^https$/u })
    .optional()
    .meta({
      description:
        'Where people get the Mac app. With it, a browser that opens a board of the server shows a page with this link, and no board. The board on a computer stays in the browser.',
    }),
  commands: COMMANDS.prefault({}).meta({
    description: 'What the board tells a person to run, at the root of the repository.',
  }),
  defaultBranch: BRANCH.default('main').meta({
    description: 'Its board opens first on a server, and the new texts go into it.',
  }),
  flows: TEXT.optional().meta({
    description: 'The file with the flows of the Storybooks, from the folder of this file.',
  }),
  locales: z
    .tuple([LOCALE], LOCALE)
    .check(refuseRepeats((locale) => locale))
    .default(['en'])
    .meta({ description: 'The language codes of the pages. The first one is the first choice.' }),
  name: TEXT.optional().meta({
    description:
      'The name of the project, and the title of the window. Without it, the ID of the `project`, or else "Soba".',
  }),
  pageIcons: z.record(z.string(), SYMBOL).default({}).meta({
    description:
      'The SF Symbol of a page, by the title of its stories, such as "Shop / Cart": "cart".',
  }),
  project: PROJECT_ID.optional().meta({
    description:
      'The fixed ID of the project on the server of the team, such as shop. Another ID is another project. The `name` can change.',
  }),
  properNames: z.array(TEXT).default([]).meta({
    description: 'The words that keep their capitals in the names of the pages and the states.',
  }),
  routes: z
    .record(z.string().regex(/^[#/]\S*$/u, 'Write a path of the app, such as /orders/:id.'), TEXT)
    .default({})
    .meta({
      description:
        'Where a link in a page leads: a path of the app, such as "/orders/:id", and the title of a page, such as "Shop / Order", or the ID of a state.',
    }),
  server: SERVER.optional(),
  storybooks: z
    .tuple([STORYBOOK], STORYBOOK)
    .check(refuseRepeats(({ prefix }) => prefix, 'prefix'))
    .meta({ description: 'The Storybooks of the team, in the order of the sidebar.' }),
  symbol: SYMBOL.optional().meta({
    description:
      'The SF Symbol of the project in the list of projects, such as cart. Without it, the first letter of the `name`.',
  }),
  texts: TEXTS.optional().meta({
    description: 'Lets people change the texts of the pages, and take them into a pull request.',
  }),
  viewports: z
    .tuple([VIEWPORT], VIEWPORT)
    .check(refuseRepeats(({ value }) => value, 'value'))
    .default([
      { fillsWindow: true, height: 1000, label: 'Desktop', value: 'desktop', width: 1440 },
      { fillsWindow: false, height: 1112, label: 'Tablet', value: 'tablet', width: 834 },
      { fillsWindow: false, height: 844, label: 'Phone', value: 'phone', width: 390 },
    ])
    .meta({ description: 'The sizes of a screen. The first one is the first choice.' }),
});

type Settings = z.infer<typeof CONFIG>;

export type Config = Settings & { name: string };

const {
  appDownloadUrl,
  commands,
  defaultBranch,
  locales,
  pageIcons,
  project,
  properNames,
  routes,
  symbol,
  viewports,
} = CONFIG.shape;

// The part of the settings that the board shows. It drops every other field, so the page of the board holds no
// server, no folder and no command of the build.
export const CLIENT_CONFIG = z.object({
  appDownloadUrl,
  commands,
  defaultBranch,
  locales,
  name: TEXT,
  pageIcons,
  // A server lists its projects itself. The board of a computer has this one alone.
  project,
  properNames,
  routes,
  storybooks: z.array(STORYBOOK.pick({ prefix: true }).strip()),
  symbol,
  // Empty, and only there when people may change the texts.
  texts: z.object({}).optional(),
  viewports,
});

export type ClientConfig = z.infer<typeof CLIENT_CONFIG>;

type Json = z.core.util.JSONType;

function readJson(text: string): Json {
  try {
    return z.json().parse(JSON.parse(text));
  } catch (error) {
    throw new Error(`${CONFIG_FILE} is not valid JSON.`, { cause: error });
  }
}

function isUnknownSetting(issue: z.core.$ZodIssue): issue is z.core.$ZodIssueUnrecognizedKeys {
  return issue.code === 'unrecognized_keys';
}

const JSON_OBJECT = z.record(z.string(), z.json());

// A copy without the names at the end of the path.
function dropSettings(
  settings: Json,
  path: readonly PropertyKey[],
  names: ReadonlySet<string>,
): Json {
  const [step, ...rest] = path;

  if (Array.isArray(settings)) {
    return settings.map((item, index) => (index === step ? dropSettings(item, rest, names) : item));
  }

  const entries = Object.entries(JSON_OBJECT.parse(settings));

  return Object.fromEntries(
    step === undefined
      ? entries.filter(([key]) => !names.has(key))
      : entries.map(([key, value]) => [
          key,
          key === step ? dropSettings(value, rest, names) : value,
        ]),
  );
}

/*
 * A name that Soba does not know is a typing error, or a setting of a newer Soba. So it is refused, except for a program
 * that takes `warn`: that one can be older than the package of the project, and goes on without the setting.
 */
export function parseConfig(text: string, warn?: (warning: string) => void): Config {
  const settings = readJson(text);
  const config = CONFIG.safeParse(settings);

  if (config.success) {
    const { data } = config;

    // The list of the projects on a server tells them apart by this name.
    return { ...data, name: data.name ?? data.project ?? 'Soba' };
  }

  const unknown = config.error.issues.filter((issue) => isUnknownSetting(issue));

  if (unknown.length > 0 && warn !== undefined) {
    const known = unknown.reduce(
      (rest, { keys, path }) => dropSettings(rest, path, new Set(keys)),
      settings,
    );

    warn(
      `This Soba does not know a setting of ${CONFIG_FILE}, and goes on without it. A newer Soba may know it.\n${z.prettifyError(new z.ZodError(unknown))}`,
    );

    return parseConfig(JSON.stringify(known));
  }

  const hint =
    unknown.length > 0
      ? '\nA newer Soba may know it. Check the spelling, or update @reyzai/soba.'
      : '';

  throw new Error(`${CONFIG_FILE} has a wrong setting.\n${z.prettifyError(config.error)}${hint}`);
}
