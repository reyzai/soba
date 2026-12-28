import type { AddressCheck } from './shell.gen.ts';

/** What the person reads under the address, or nothing when a server is there. */
export function describeAddressCheck(check: AddressCheck): string | null {
  switch (check.kind) {
    case 'invalidAddress': {
      return 'Write the address like design.example.com.';
    }

    case 'invalidSignIn': {
      return 'The sign-in of this server is not valid.';
    }

    case 'known': {
      return null;
    }

    case 'new': {
      return null;
    }

    case 'notProtected': {
      return 'This address is not protected by Cloudflare Access.';
    }

    case 'unreachable': {
      return `${new URL(check.address).host} does not answer.`;
    }

    default: {
      return check satisfies never;
    }
  }
}
