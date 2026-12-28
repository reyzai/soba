import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Button } from '@soba/ui/components/ui/button';
import { useSidebar } from '@soba/ui/components/ui/sidebar';
import { cn } from '@soba/ui/lib/utils';

import { capsuleVariants } from './capsule-variants.ts';
import { useReadyVersion } from './ready-update.ts';

const LABEL = 'Show or hide the sidebar';

export function SidebarToggle(): JSX.Element {
  const { isMobile, open, openMobile, switchSidebar } = useSidebar();
  const readyVersion = useReadyVersion();
  const isShown = isMobile ? openMobile : open;

  // A closed sidebar hides the card of the update.
  const hidesUpdate = readyVersion !== null && !isShown;

  return (
    <Button
      aria-label={hidesUpdate ? `${LABEL}. Soba ${readyVersion} is ready` : LABEL}
      className={cn(capsuleVariants(), 'relative')}
      onClick={switchSidebar}
      size="icon-sm"
      variant="ghost"
    >
      <BoardIcon symbol="sidebar.left" />
      {hidesUpdate && <span className="absolute top-0 right-0 size-2 rounded-full bg-primary" />}
    </Button>
  );
}
