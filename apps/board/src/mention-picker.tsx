import type { JSX, RefObject } from 'react';

import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEffect, useEffectEvent, useState } from 'react';

import type { Mention } from '#server/mention.ts';

import type { MentionOption } from './mention-options.ts';
import type { MentionStart } from './typed-mention.ts';

import { useBoard } from './board-context.ts';
import { MentionList } from './mention-list.tsx';
import { findMentionOptions, isAgentName } from './mention-options.ts';
import { showSettingsPane } from './open-dialog.ts';
import { useProjectPeople } from './project-people.ts';
import { useRunAgents } from './run-agents.ts';
import { readTypedMention, replaceTypedMention } from './typed-mention.ts';
import { useListKeys } from './use-list-keys.ts';
import { useMentionLoads } from './use-mention-loads.ts';
import { useMyPersonId } from './use-my-person-id.ts';

// Null for a row that leads to the settings of the agents.
function toMention({ choice }: MentionOption): Mention | null {
  // `readComment` finds the start.
  if (choice.kind === 'person') {
    return { id: choice.person.id, kind: 'person', name: choice.person.name, start: 0 };
  }

  return choice.kind === 'setup' || choice.isTooOld
    ? null
    : { kind: 'agent', name: choice.name, start: 0 };
}

interface MentionPickerProps {
  readonly field: RefObject<HTMLElement | null>;
  readonly isEdit: boolean;
  readonly participantIds: readonly string[];
}

// Opens the list of the people and the agents after an "@". Lexical has a plugin for such a list, but it opens it in a
// transition of React. React holds a transition while the board still loads something in an async one.
export function MentionPicker(props: MentionPickerProps): JSX.Element | null {
  const { field, isEdit, participantIds } = props;
  const [editor] = useLexicalComposerContext();
  const { name: board } = useBoard();
  const agents = useRunAgents();
  const { people } = useProjectPeople();
  const myId = useMyPersonId();
  // Null while the caret is after other words, and after a choice.
  const [typed, setTyped] = useState<MentionStart | null>(null);
  // The "@" whose list the person closed. It stays closed until the caret leaves its words.
  const [closedId, setClosedId] = useState<string | null>(null);
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const query = typed?.written.slice(1) ?? '';

  const { hiddenPeopleCount, options } = findMentionOptions(
    {
      agents: isEdit ? null : agents,
      people: (board === undefined ? null : people) ?? [],
    },
    { myId, participantIds, query },
  );

  // A name has spaces, but words that go on after an "@" and find nobody are no name. On the board of a computer nobody
  // else is there, so only the name of an agent opens the list.
  const isOpen =
    typed !== null &&
    typed.id !== closedId &&
    (options.length > 0 || (!/\s/u.test(query) && (board !== undefined || isAgentName(query))));

  const selectedIndex = Math.max(
    0,
    options.findIndex(({ key }) => key === pickedKey),
  );

  function changeTyped(start: MentionStart | null): void {
    setTyped(start);

    if (start === null) {
      setPickedKey(null);
    }
  }

  function pick(option: MentionOption): void {
    const mention = toMention(option);

    changeTyped(null);

    editor.update(() => {
      replaceTypedMention(mention);
    });

    if (mention === null) {
      showSettingsPane('agents');
    }
  }

  useMentionLoads(isOpen, board);

  useListKeys({
    isOpen,
    onBlur: () => {
      changeTyped(null);
    },
    onClose: () => {
      setClosedId(typed?.id ?? null);
      setPickedKey(null);
    },
    onMove: (step) => {
      setPickedKey(options.at((selectedIndex + step) % options.length)?.key ?? null);
    },
    onPick: () => {
      const option = options[selectedIndex];

      if (option !== undefined) {
        pick(option);
      }

      return option !== undefined;
    },
  });

  const readChange = useEffectEvent(() => {
    const start = editor.isEditable() ? editor.read(readTypedMention) : null;

    changeTyped(start);

    if (start?.id !== closedId) {
      setClosedId(null);
    }
  });

  useEffect(() => editor.registerUpdateListener(readChange), [editor]);

  return isOpen ? (
    <MentionList
      field={field}
      hasPeople={board !== undefined}
      hiddenPeopleCount={hiddenPeopleCount}
      isEdit={isEdit}
      options={options}
      query={query}
      selectedKey={options[selectedIndex]?.key}
      onHover={setPickedKey}
      onPick={pick}
    />
  ) : null;
}
