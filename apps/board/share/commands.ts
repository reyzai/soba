import type { ParseArgsOptionDescriptor } from 'node:util';

interface Option extends ParseArgsOptionDescriptor {
  readonly description: string;
  // What a person writes behind the option, such as `<branch>`. A switch has none.
  readonly value?: string;
}

export interface Command {
  // Each one is a paragraph of the help, below the options.
  readonly notes?: readonly string[];
  readonly options: Readonly<Record<string, Option>>;
  // What a person writes behind the options. Without it, the command refuses such a word.
  readonly positionals?: string;
  readonly summary: string;
}

const SERVER = {
  description: 'The address of the server. Without it, `server` of soba.config.json.',
  type: 'string',
  value: 'https://<host>',
} as const;

const TOKEN_NOTE =
  'The API token of Cloudflare comes from CLOUDFLARE_API_TOKEN. Without it, the command shows a link that selects the rights, and asks for the token. It stores the token nowhere.';

// The options of each command, for the command itself and for its help.
export const COMMANDS = {
  'check-flows': {
    options: {},
    summary: 'Fails when a flow names a state that no story has',
  },
  delete: {
    options: {
      board: {
        description: 'The board that CI published for a branch, such as branch:my-branch.',
        type: 'string',
        value: 'branch:<git branch>',
      },
      branch: {
        description: 'Your live board of this git branch. Give it again for more.',
        multiple: true,
        type: 'string',
        value: '<git branch>',
      },
      server: SERVER,
    },
    summary: 'Deletes the board of a branch that is merged or closed, with its comments',
  },
  deploy: {
    notes: [TOKEN_NOTE],
    options: { server: SERVER },
    summary: 'Brings this version of Soba and your settings to the server of the team',
  },
  link: {
    notes: [
      'Without an address of a repository, it links the one of this clone. It asks before it changes anything.',
    ],
    options: { server: SERVER },
    positionals: '[<address of the repository>]',
    summary: 'Lets a moved repository, or another address of it, publish to its project',
  },
  mcp: {
    options: {
      cwd: {
        description: 'The folder of the project. Without it, the one where the command starts.',
        type: 'string',
        value: '<folder>',
      },
    },
    summary: 'Gives an agent its tools. The agent starts it',
  },
  publish: {
    notes: [
      'Without a folder, it builds the Storybooks of soba.config.json first. A Storybook that something else built needs the package @reyzai/soba-bridge in its addons.',
    ],
    options: {
      board: {
        description: 'The board to publish to. Without it, your live board of the git branch.',
        type: 'string',
        value: '<name>',
      },
      server: SERVER,
      watch: {
        default: false,
        description: 'Publishes again after each build into the folders.',
        type: 'boolean',
      },
    },
    positionals: '[<prefix>=<folder> ...]',
    summary: 'Publishes your Storybooks once, for CI',
  },
  setup: {
    notes: [
      'It shows what it makes, and asks before it changes anything. A second run goes on where an earlier one stopped. It deletes nothing.',
      TOKEN_NOTE,
    ],
    options: {
      allow: {
        description:
          'Who may sign in: an email domain, such as example.com, or one address. Give it again for more.',
        multiple: true,
        type: 'string',
        value: '<domain or address>',
      },
      'print-secret': {
        default: false,
        description:
          'Prints the service token for CI, and puts nothing into the secrets on GitHub.',
        type: 'boolean',
      },
      server: {
        ...SERVER,
        description:
          'The address of the new server, on a domain of your Cloudflare account. Without it, `server` of soba.config.json.',
      },
      yes: {
        default: false,
        description: 'Makes everything in the plan without a question.',
        type: 'boolean',
      },
    },
    summary: 'Makes the server of the team in your Cloudflare account',
  },
  share: {
    notes: [
      'While it runs, each text that somebody saves on your board goes into your message files. It prints the text and its author, and commits nothing.',
    ],
    options: {
      'no-texts': {
        default: false,
        description: 'Leaves your message files as they are. The texts then wait on the board.',
        type: 'boolean',
      },
      server: SERVER,
    },
    summary: 'Publishes your git branch to the server of the team, and again after each change',
  },
  start: {
    options: {},
    summary: 'The board on your computer. It builds a Storybook again when its sources change',
  },
  texts: {
    options: { server: SERVER },
    summary: 'Takes the published texts of the board into the code',
  },
} as const satisfies Readonly<Record<string, Command>>;

export type CommandName = keyof typeof COMMANDS;

export function isCommandName(name: string): name is CommandName {
  return Object.hasOwn(COMMANDS, name);
}
