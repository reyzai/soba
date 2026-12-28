import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';
import { cn } from '@soba/ui/lib/utils';
import { useState } from 'react';

import { capsuleVariants } from './capsule-variants.ts';
import { requestRestart, useReadyVersion } from './ready-update.ts';

const RELEASES_URL = 'https://github.com/reyzai/soba/releases';

// Waits over the foot of the sidebar until the person has the time for the update of the Mac app.
export function UpdateCard(): JSX.Element | null {
  const version = useReadyVersion();
  const [isRestarting, setIsRestarting] = useState(false);

  if (version === null) {
    return null;
  }

  return (
    <section
      aria-label="Update of Soba"
      className="mx-2.5 mb-1 flex shrink-0 items-center gap-2 rounded-xl bg-raised py-2 pr-2 pl-3 shadow-raised"
    >
      <div className="flex min-w-0 flex-1 flex-col items-start leading-4">
        <p className="text-sm leading-4 font-semibold">Soba {version} is ready</p>

        <a
          className="rounded-sm text-xs leading-4 text-muted-foreground outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring"
          href={`${RELEASES_URL}/tag/v${encodeURIComponent(version)}`}
          rel="noreferrer"
          target="_blank"
        >
          What’s New
        </a>
      </div>

      <Button
        className={cn(capsuleVariants({ variant: 'filled' }), 'px-3')}
        focusableWhenDisabled
        loading={isRestarting}
        size="sm"
        onClick={() => {
          setIsRestarting(true);

          requestRestart(() => {
            setIsRestarting(false);
          });
        }}
      >
        Restart
      </Button>
    </section>
  );
}
