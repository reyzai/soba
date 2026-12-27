import satisfies from 'spdx-satisfies';

import type { Notice } from './notice.ts';

import { ACCEPTED_LICENSES } from './accepted-licenses.ts';

const DIVIDER_WIDTH = 80;
const DIVIDER = '-'.repeat(DIVIDER_WIDTH);

const INTRODUCTION =
  'Soba contains the work of other people. Each part is listed here with its licence.';

// The check throws for a name that SPDX does not know.
function isAccepted(license: string): boolean {
  try {
    return satisfies(license, [...ACCEPTED_LICENSES]);
  } catch {
    return false;
  }
}

function checkLicenses({ licenses, name }: Notice): void {
  const others = licenses.filter((license) => !isAccepted(license));

  if (licenses.length === 0 || others.length > 0) {
    throw new Error(`${name} has no accepted licence: ${others.join(', ') || 'it is unknown'}.`);
  }
}

// Writes each licence text once, under the parts that have it. It throws for a part with a licence that
// nobody accepted.
export function formatNotices(notices: readonly Notice[]): string {
  for (const notice of notices) {
    checkLicenses(notice);
  }

  const texts = Map.groupBy(
    notices.toSorted((left, right) => left.name.localeCompare(right.name, 'en')),
    ({ text }) => text.trim(),
  );

  const sections = [...texts].map(([text, parts]) => {
    const lines = new Set(
      parts.map(({ licenses, name, source }) => `${name} (${licenses.join(', ')})\n  ${source}`),
    );

    return `${[...lines].join('\n')}\n\n${text}\n`;
  });

  return [`${INTRODUCTION}\n`, ...sections].join(`\n${DIVIDER}\n\n`);
}
