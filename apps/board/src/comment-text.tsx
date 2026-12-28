import type { JSX } from 'react';

import type { Mention } from '#server/mention.ts';

import type { CommentText as Text } from './mention.ts';

import { mentionVariants } from './mention-variants.ts';
import { splitMentions } from './mention.ts';
import { useTeam } from './team.ts';
import { useMyPersonId } from './use-my-person-id.ts';

// A comment as its readers see it.
export function CommentText({ mentions, text }: Text): JSX.Element {
  const members = useTeam((team) => team.members);
  const myId = useMyPersonId();

  function findWhom(mention: Mention): 'me' | 'other' | 'past' {
    if (mention.kind === 'agent') {
      return 'other';
    }

    if (mention.id === myId) {
      return 'me';
    }

    return members.some(({ id }) => id === mention.id) ? 'other' : 'past';
  }

  return (
    <>
      {splitMentions({ mentions, text }).map(({ mention, start, text: part }) =>
        mention === null ? (
          part
        ) : (
          <span className={mentionVariants({ whom: findWhom(mention) })} key={start}>
            {part}
          </span>
        ),
      )}
    </>
  );
}
