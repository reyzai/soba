import type { MenuTextMatch } from '@lexical/react/LexicalTypeaheadMenuPlugin';
import type { TextNode } from 'lexical';
import type { JSX, RefObject } from 'react';

import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { LexicalTypeaheadMenuPlugin } from '@lexical/react/LexicalTypeaheadMenuPlugin';
import {
  $createTextNode,
  COMMAND_PRIORITY_CRITICAL,
  KEY_ENTER_COMMAND,
  KEY_ESCAPE_COMMAND,
} from 'lexical';
import { useEffect, useState } from 'react';

import type { Mention } from '#server/mention.ts';

import type { MentionOption } from './mention-options.ts';

import { createListRenderer } from './mention-menu.tsx';
import { createMention } from './mention-node.ts';
import { findMentionOptions } from './mention-options.ts';
import { showSettingsPane } from './open-dialog.ts';
import { useTeam } from './team.ts';
import { useMyPersonId } from './use-my-person-id.ts';

// An address such as "ada@lumen.example" is no mention.
const MENTION_START = /(?:^|[\s(])(?<written>@(?<query>(?:[^\s@][^@]{0,59})?))$/u;

function toMention({ choice }: MentionOption): Mention | null {
  if (choice.kind === 'setup') {
    return null;
  }

  // `readComment` finds the start.
  return choice.kind === 'agent'
    ? { kind: 'agent', name: choice.name, start: 0 }
    : { id: choice.member.id, kind: 'person', name: choice.member.name, start: 0 };
}

function pick(option: MentionOption, typed: TextNode | null, close: () => void): void {
  const mention = toMention(option);

  if (mention === null) {
    typed?.remove();
    showSettingsPane('agents');
  } else {
    const node = createMention(mention);
    const space = $createTextNode(' ');

    typed?.replace(node);
    node.insertAfter(space);
    space.select();
  }

  close();
}

interface MentionPickerProps {
  readonly field: RefObject<HTMLElement | null>;
  readonly isEdit: boolean;
  readonly participantIds: readonly string[];
}

// Opens the list of the people and the agents after an "@". It takes the keys before the field does.
export function MentionPicker(props: MentionPickerProps): JSX.Element {
  const { field, isEdit, participantIds } = props;
  const [editor] = useLexicalComposerContext();
  const agents = useTeam((team) => team.agents);
  const members = useTeam((team) => team.members);
  const myId = useMyPersonId();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');

  function find(text: string): ReturnType<typeof findMentionOptions> {
    return findMentionOptions({ agents, members }, { isEdit, myId, participantIds, query: text });
  }

  const { hiddenPeopleCount, options } = find(query);

  // A name has spaces. Words that go on after an "@" and find nobody are no name.
  function matchMention(text: string): MenuTextMatch | null {
    const { query: name = '', written } = MENTION_START.exec(text)?.groups ?? {};

    if (written === undefined || (/\s/u.test(name) && find(name).options.length === 0)) {
      return null;
    }

    return {
      leadOffset: text.length - written.length,
      matchingString: name,
      replaceableString: written,
    };
  }

  // Without a match, an Enter closes the list. The next one sends the comment.
  useEffect(
    () =>
      isOpen && options.length === 0
        ? editor.registerCommand(
            KEY_ENTER_COMMAND,
            (event) => {
              event?.preventDefault();

              return editor.dispatchCommand(
                KEY_ESCAPE_COMMAND,
                event ?? new KeyboardEvent('keydown'),
              );
            },
            COMMAND_PRIORITY_CRITICAL,
          )
        : undefined,
    [editor, isOpen, options.length],
  );

  return (
    <LexicalTypeaheadMenuPlugin
      commandPriority={COMMAND_PRIORITY_CRITICAL}
      options={[...options]}
      triggerFn={matchMention}
      menuRenderFn={createListRenderer({ field, hiddenPeopleCount, options, query })}
      onClose={() => {
        setIsOpen(false);
      }}
      onOpen={() => {
        setIsOpen(true);
      }}
      onQueryChange={(typed) => {
        setQuery(typed ?? '');
      }}
      onSelectOption={pick}
    />
  );
}
