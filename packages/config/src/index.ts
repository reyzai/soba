import { z } from 'zod';

export const CONFIG_FILE = 'soba.config.json';

// The board on the computer of a person. The Mac app looks for it here.
export const LOCAL_PORT = 6013;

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

const LOCAL_ADDRESS = /^https?:\/\/(?:127\.0\.0\.1|localhost)(?::|$)/u;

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
const SYMBOL = z
  .string()
  .regex(/^[\da-z]+(?:\.[\da-z]+)*$/u, 'Write the name of an SF Symbol, such as cart.fill.');

const ACCESS = z
  .strictObject({
    audience: TEXT.meta({ description: 'The audience tag of the Access application.' }),
    teamHost: z.hostname().meta({
      description: "The host of the team's sign-in page, such as acme.cloudflareaccess.com.",
    }),
  })
  .meta({ description: 'The Cloudflare Access application in front of the server.' });

const SERVER = z
  .strictObject({
    access: ACCESS.optional(),
    address: SERVER_ADDRESS.meta({
      description: 'Where people share their boards, such as https://design.example.com.',
    }),
    name: TEXT.optional().meta({
      description:
        'The name in the server list of the Mac app. Without it, the `name` of the board.',
    }),
  })
  // The server answers nobody without the token that Access writes.
  .refine(({ access, address }) => access !== undefined || LOCAL_ADDRESS.test(address), {
    message: 'Add the Cloudflare Access application in front of the server.',
    path: ['access'],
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
        'The program and its arguments that build the Storybook, for `soba share`. It runs in `app`, and gets the folder of the result in `SBCONFIG_OUTPUT_DIR`, which Storybook reads itself.',
    }),
    folder: TEXT.default('storybook-static').meta({ description: 'The built Storybook.' }),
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
  publish: TEXT.default('soba share'),
  start: TEXT.default('soba start'),
  texts: TEXT.default('soba texts'),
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
  name: TEXT.default('Soba').meta({ description: 'The name in the title of the window.' }),
  pageIcons: z.record(z.string(), SYMBOL).default({}).meta({
    description:
      'The SF Symbol of a page, by the title of its stories, such as "Shop / Cart": "cart".',
  }),
  properNames: z.array(TEXT).default([]).meta({
    description: 'The words that keep their capitals in the names of the pages and the states.',
  }),
  server: SERVER.optional(),
  storybooks: z
    .tuple([STORYBOOK], STORYBOOK)
    .check(refuseRepeats(({ prefix }) => prefix, 'prefix'))
    .meta({ description: 'The Storybooks of the team, in the order of the sidebar.' }),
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

export type Config = z.infer<typeof CONFIG>;

const { commands, defaultBranch, locales, name, pageIcons, properNames, viewports } = CONFIG.shape;

// The part of the settings that the board shows. It drops every other field, so the page of the board holds no
// server, no folder and no command of the build.
export const CLIENT_CONFIG = z.object({
  commands,
  defaultBranch,
  locales,
  name,
  pageIcons,
  properNames,
  storybooks: z.array(STORYBOOK.pick({ prefix: true }).strip()),
  // Empty, and only there when people may change the texts.
  texts: z.object({}).optional(),
  viewports,
});

export type ClientConfig = z.infer<typeof CLIENT_CONFIG>;

function readJson(text: string): z.core.util.JSONType {
  try {
    return z.json().parse(JSON.parse(text));
  } catch (error) {
    throw new Error(`${CONFIG_FILE} is not valid JSON.`, { cause: error });
  }
}

export function parseConfig(text: string): Config {
  const config = CONFIG.safeParse(readJson(text));

  if (!config.success) {
    throw new Error(`${CONFIG_FILE} has a wrong setting.\n${z.prettifyError(config.error)}`);
  }

  return config.data;
}
