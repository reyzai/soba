import publicDomains from 'free-email-domains';
import { z } from 'zod';

// The package does not have them.
const OTHER_PUBLIC_DOMAINS = [
  'disroot.org',
  'hey.com',
  'mailbox.org',
  'startmail.com',
  'vodafone.de',
  'yandex.com.tr',
  'zohomail.eu',
];

const PUBLIC_DOMAINS: ReadonlySet<string> = new Set([...publicDomains, ...OTHER_PUBLIC_DOMAINS]);

const DOMAIN = z.hostname().regex(/\./u);

// Who may sign in: email domains, and single addresses.
export interface AllowedPeople {
  readonly addresses: readonly string[];
  readonly domains: readonly string[];
}

// Whether everybody can get an address there.
export function isPublicDomain(domain: string): boolean {
  return PUBLIC_DOMAINS.has(domain.toLowerCase());
}

export function refusePublicDomain({ domains }: AllowedPeople): void {
  const publicDomain = domains.find((domain) => isPublicDomain(domain));

  if (publicDomain !== undefined) {
    throw new Error(
      `Everybody can get an address at ${publicDomain}, so it would let every person in. Name each person: --allow alice@${publicDomain}`,
    );
  }
}

// Reads what a person wrote, such as `example.com`, `@example.com` or `alice@example.com`.
export function readAllowedPeople(words: readonly string[]): AllowedPeople {
  const names = new Set(words.map((word) => word.trim().toLowerCase().replace(/^@/u, '')));
  const addresses = [...names].filter((name) => z.email().safeParse(name).success);
  const domains = [...names].filter((name) => DOMAIN.safeParse(name).success);
  const wrong = [...names.difference(new Set([...addresses, ...domains]))];

  if (names.size === 0 || wrong.length > 0) {
    throw new Error(
      `Write an email domain, such as example.com, or an address, such as alice@example.com. "${wrong.join(', ')}" is none.`,
    );
  }

  const people = { addresses, domains };

  refusePublicDomain(people);

  return people;
}

export function formatAllowedPeople({ addresses, domains }: AllowedPeople): string {
  return [...domains.map((domain) => `everybody with an address @${domain}`), ...addresses].join(
    ', ',
  );
}
