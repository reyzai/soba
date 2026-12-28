import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { cva } from 'class-variance-authority';

import type { OpenProject } from './open-project.ts';
import type { SwitchPlace } from './project-switch-variants.ts';

import { ProjectName } from './project-name.tsx';
import { ProjectTile } from './project-tile.tsx';
import { readComputerName } from './read-computer-name.ts';

// A narrow header has room for the tile alone. A screen reader still says the names.
const textVariants = cva('flex min-w-0 flex-1', {
  variants: {
    place: {
      path: 'items-center gap-1.5 @max-4xl/header:sr-only',
      sidebar: 'flex-col items-start',
    },
  },
});

const chevronVariants = cva('size-4 text-muted-foreground', {
  variants: { place: { path: '@max-4xl/header:hidden', sidebar: '' } },
});

interface OpenProjectLabelProps {
  readonly hasMenu: boolean;
  readonly open: OpenProject;
  readonly place: SwitchPlace;
}

// The open project and the server that holds it.
export function OpenProjectLabel(props: OpenProjectLabelProps): JSX.Element {
  const { hasMenu, open, place } = props;
  const { project, serverName } = open;
  const isInSidebar = place === 'sidebar';

  return (
    <>
      <ProjectTile project={project} size={isInSidebar ? 'default' : 'sm'} />

      <span className={textVariants({ place })}>
        <ProjectName className="max-w-full leading-4" project={project} />

        <span className="flex max-w-full min-w-0 items-center gap-1 text-xs font-normal text-muted-foreground">
          {/* An app of an earlier version does not know these two symbols. */}
          <BoardIcon
            className="size-3.5"
            fallback="macwindow"
            symbol={serverName === null ? 'laptopcomputer' : 'server.rack'}
          />

          <span className="truncate">
            <bdi>{serverName ?? readComputerName()}</bdi>
            {serverName === null && isInSidebar && ' · No sign-in'}
          </span>
        </span>
      </span>

      {hasMenu && (
        <BoardIcon
          className={chevronVariants({ place })}
          fallback="chevron.down"
          symbol={isInSidebar ? 'chevron.up.chevron.down' : 'chevron.down'}
        />
      )}
    </>
  );
}
