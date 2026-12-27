import publicDomains from 'free-email-domains';
import { z } from 'zod';

const PUBLIC_DOMAINS: ReadonlySet<string> = new Set(publicDomains);

const DOMAIN = z.hostname().regex(/\./u);

// Who may sign in: email domains, and single addresses.
export interface AllowedPeople {
  readonly addresses: readonly string[];
  readonly domains: readonly string[];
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

  const publicDomain = domains.find((domain) => PUBLIC_DOMAINS.has(domain));

  if (publicDomain !== undefined) {
    throw new Error(
      `Everybody can get an address at ${publicDomain}, so it would let every person in. Name each person: --allow alice@${publicDomain}`,
    );
  }

  return { addresses, domains };
}

export function formatAllowedPeople({ addresses, domains }: AllowedPeople): string {
  return [...domains.map((domain) => `everybody with an address @${domain}`), ...addresses].join(
    ', ',
  );
}
