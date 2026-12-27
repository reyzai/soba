import type { JSX } from 'react';

import { Avatar, AvatarFallback, AvatarImage } from '@soba/ui/components/ui/avatar';
import { Button } from '@soba/ui/components/ui/button';

import type { Participant } from './room-state.ts';

import { capsuleVariants } from './capsule-variants.ts';
import { toPersonStyle } from './person-color.ts';

interface TextHolderNoteProps {
  readonly hasDraft: boolean;
  readonly holder: Participant;
  readonly onTakeOver: () => void;
}

// One person at a time edits a message, and this says who does it now.
export function TextHolderNote(props: TextHolderNoteProps): JSX.Element {
  const { hasDraft, holder, onTakeOver } = props;
  const { color, name, personId, photo } = holder;

  return (
    <div className="flex items-center gap-2 rounded-lg bg-muted p-2">
      <Avatar className="ring-2 ring-(--person)" size="sm" style={toPersonStyle(color)}>
        <AvatarFallback name={name} seed={personId} />
        {photo !== undefined && <AvatarImage alt="" src={photo} />}
      </Avatar>

      <output className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">{`${name} is editing`}</span>

        {hasDraft && (
          <span className="text-xs text-muted-foreground">
            Your text is not saved. It stays here.
          </span>
        )}
      </output>

      <Button className={capsuleVariants()} size="sm" variant="outline" onClick={onTakeOver}>
        Take over
      </Button>
    </div>
  );
}
