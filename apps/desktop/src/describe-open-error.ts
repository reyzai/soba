import type { OpenError, Server } from './shell.gen.ts';

/** What the default button of an error does. */
export type RecoveryAction = 'openFirstBoard' | 'remove' | 'signIn' | 'tryAgain';

/** An error of a server that stays in the list. */
export type ServerError = Exclude<OpenError, { readonly kind: 'notSoba' }>;

interface OpenErrorDescription {
  readonly action: RecoveryAction;
  readonly command?: string;
  readonly text: string;
  readonly title: string;
}

function describeUnreachable(server: Server, isOnline: boolean): OpenErrorDescription {
  if (server.startCommand !== null) {
    return {
      action: 'tryAgain',
      command: server.startCommand,
      text: 'Start one in the terminal. The board opens when you come back to this window.',
      title: 'No board runs on this Mac',
    };
  }

  if (!isOnline) {
    return {
      action: 'tryAgain',
      text: `${server.name} opens by itself when the connection is back.`,
      title: 'You are offline',
    };
  }

  return {
    action: 'tryAgain',
    text: `Nothing came back from ${new URL(server.address).host}. Check your network or your VPN, then try again.`,
    title: `${server.name} does not answer`,
  };
}

export function describeOpenError(
  error: ServerError,
  server: Server,
  isOnline: boolean,
): OpenErrorDescription {
  const { host } = new URL(server.address);

  switch (error.kind) {
    case 'accountRefused': {
      return {
        action: 'signIn',
        text: `${host} did not accept your account. Ask for access, or sign in with another account.`,
        title: 'This account has no access',
      };
    }

    case 'appTooOld': {
      return {
        action: 'tryAgain',
        text: `${host} needs Soba ${error.version} or later. Choose Soba > Check for Updates… in the menu bar.`,
        title: `Update Soba to open ${server.name}`,
      };
    }

    case 'boardDeleted': {
      return {
        action: 'openFirstBoard',
        text: `The board is no longer on ${server.name}. You can open its first board and pick another one there.`,
        title: `“${error.board}” was deleted`,
      };
    }

    case 'failing': {
      return {
        action: 'tryAgain',
        text: `${host} answered with the HTTP status ${String(error.status)} and no board. Your Mac and your network work. Try again in a minute.`,
        title: `The server of ${server.name} fails`,
      };
    }

    case 'notProtected': {
      return {
        action: 'tryAgain',
        text: `Cloudflare Access no longer protects ${host} for your team, so Soba opened nothing. Ask your team, then try again.`,
        title: `${server.name} is not protected`,
      };
    }

    case 'signInFailed': {
      return {
        action: 'signIn',
        text: 'The browser did not finish the sign-in. Start it again when you are ready.',
        title: 'The sign-in did not finish',
      };
    }

    case 'signedOut': {
      return {
        action: 'signIn',
        text: 'Your browser asks for your work account. Then the board opens.',
        title: `Sign in to ${server.name}`,
      };
    }

    case 'teamChanged': {
      return {
        action: 'remove',
        text: `The address now belongs to the team ${error.teamHost}. When your team says that this is right, remove ${server.name} and add it again.`,
        title: `${server.name} has another team`,
      };
    }

    case 'unreachable': {
      return describeUnreachable(server, isOnline);
    }

    default: {
      return error satisfies never;
    }
  }
}
