import type { JSX } from 'react';

import type { PublishedBoard } from '#server/published-board.ts';

import { toBoardLabel } from './boards.ts';
import { DetailRow } from './detail-row.tsx';
import { ExactTime } from './exact-time.tsx';
import { readAppVersion } from './read-app-version.ts';
import { SettingGroup } from './setting-group.tsx';

// As long as the short commit of git.
const SHORT_COMMIT_LENGTH = 7;

interface BoardDetailsProps {
  // Null for a board with no server, and for one that the server does not list.
  readonly board: PublishedBoard | null;
}

export function BoardDetails({ board }: BoardDetailsProps): JSX.Element {
  const appVersion = readAppVersion();

  return (
    <SettingGroup title="This board">
      <DetailRow label="Address">{location.origin}</DetailRow>

      {board !== null && (
        <>
          <DetailRow label="Open board">{toBoardLabel(board)}</DetailRow>

          <DetailRow label="Last published">
            <ExactTime time={board.publishedAt} />
          </DetailRow>

          {board.commit !== null && (
            <DetailRow label="Commit">
              <code className="font-mono">{board.commit.slice(0, SHORT_COMMIT_LENGTH)}</code>
            </DetailRow>
          )}
        </>
      )}

      {appVersion !== undefined && <DetailRow label="App version">{appVersion}</DetailRow>}
    </SettingGroup>
  );
}
