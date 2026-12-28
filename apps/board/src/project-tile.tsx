import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { cva } from 'class-variance-authority';

import type { ListedProject } from '#server/project.ts';

import { isDesktopApp } from './is-desktop-app.ts';
import { MAX_HUE } from './settings.ts';

const projectTileVariants = cva(
  'flex shrink-0 items-center justify-center rounded-tile bg-swatch font-semibold text-white',
  {
    variants: {
      size: {
        sm: 'size-4.5 text-xs',
        default: 'size-6 text-sm',
      },
    },
  },
);

const projectSymbolVariants = cva('', {
  variants: { size: { sm: 'size-4', default: 'size-5' } },
});

const FIRST_LETTER = /^./su;

const HASH_FACTOR = 31;

// The ID never changes, so the colour stays when the name does.
function toHue(id: string): number {
  return Array.from(id, (letter) => letter.codePointAt(0) ?? 0).reduce(
    (hash, code) => (hash * HASH_FACTOR + code) % MAX_HUE,
    0,
  );
}

// A person has a round face, so a square stands for a project alone.
const TILE_CHROMA = 0.15;

interface ProjectTileProps {
  readonly project: Pick<ListedProject, 'id' | 'name' | 'symbol'>;
  readonly size?: 'default' | 'sm';
}

// Only the Mac app draws the symbols.
export function ProjectTile({ project, size = 'default' }: ProjectTileProps): JSX.Element {
  const { id, name, symbol } = project;

  return (
    <span
      aria-hidden
      className={projectTileVariants({ size })}
      style={{ '--hue': toHue(id ?? ''), '--swatch-chroma': TILE_CHROMA }}
    >
      {symbol !== null && isDesktopApp() ? (
        <BoardIcon
          className={projectSymbolVariants({ size })}
          fallback="macwindow"
          symbol={symbol}
        />
      ) : (
        FIRST_LETTER.exec(name)?.[0].toUpperCase()
      )}
    </span>
  );
}
