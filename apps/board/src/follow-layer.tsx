import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';
import { Kbd } from '@soba/ui/components/ui/kbd';
import { useEffect, useRef } from 'react';

import { capsuleVariants } from './capsule-variants.ts';
import { openLayer } from './layers.ts';
import { NewVersionNote } from './new-version-note.tsx';
import { toPersonStyle } from './person-color.ts';
import { room, useRoom } from './room.ts';

// Says whom this person follows, who asks to be followed, and when Soba has a new version.
export function FollowLayer(): JSX.Element {
  const layer = useRef<HTMLDivElement>(null);
  const participants = useRoom((state) => state.participants);
  const followedId = useRoom((state) => state.followedId);
  const inviterId = useRoom((state) => state.inviterId);
  const isOutdated = useRoom((state) => state.connection === 'outdated');
  const followed = participants.find(({ id }) => id === followedId);
  const inviter = participants.find(({ id }) => id === inviterId);

  useEffect(() => {
    if (layer.current !== null) {
      openLayer(layer.current);
    }
  }, []);

  return (
    <div
      className="pointer-events-none fixed inset-0 m-0 size-full max-h-none max-w-none overflow-clip border-0 bg-transparent p-0 text-foreground"
      data-layer="live-notes"
      popover="manual"
      ref={layer}
    >
      {followed && (
        <div
          className="absolute inset-0 border-3 border-(--person)"
          style={toPersonStyle(followed.color)}
        />
      )}

      <output className="fixed inset-x-0 top-below-header flex justify-center pt-2">
        {followed && (
          <p
            className="pointer-events-auto flex items-center gap-2 rounded-full bg-(--person-strong) px-3 py-1.5 text-sm font-medium text-white shadow-sm"
            style={toPersonStyle(followed.color)}
          >
            {`Following ${followed.name}`}
            <Kbd className="bg-white/20 text-white">Esc</Kbd>
          </p>
        )}
      </output>

      <section
        aria-label="Notes"
        aria-live="polite"
        className="absolute right-4 bottom-4 flex max-w-80 flex-col gap-2"
      >
        {isOutdated && <NewVersionNote />}

        {inviter && (
          <div className="pointer-events-auto flex flex-col gap-3 rounded-lg border bg-card p-4 text-sm shadow-lg">
            <p>
              <strong className="font-medium">{inviter.name}</strong> asks you to follow
            </p>

            <div className="flex gap-2">
              <Button
                className={capsuleVariants({ variant: 'filled' })}
                size="sm"
                onClick={() => {
                  room.follow(inviter.id);
                }}
              >
                Follow
              </Button>

              <Button
                className={capsuleVariants()}
                size="sm"
                variant="outline"
                onClick={() => {
                  room.refuseInvitation();
                }}
              >
                Not now
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
