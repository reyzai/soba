import type { JSX, RefObject } from 'react';

import { Command, CommandGroup, CommandItem, CommandList } from '@soba/ui/components/ui/command';
import { Popover, PopoverContent } from '@soba/ui/components/ui/popover';
import { useEffect, useRef } from 'react';

import type { MentionOption, MentionOptions } from './mention-options.ts';

import { MentionMiss } from './mention-miss.tsx';
import { MentionRow } from './mention-row.tsx';
import { PEOPLE_FAILED, PEOPLE_LOADING } from './people-texts.ts';
import { useProjectPeople } from './project-people.ts';

interface MentionListProps extends MentionOptions {
  readonly field: RefObject<HTMLElement | null>;
  // Whether the project can have other people at all.
  readonly hasPeople: boolean;
  // A change of a comment that is there already.
  readonly isEdit: boolean;
  readonly onHover: (key: string) => void;
  readonly onPick: (option: MentionOption) => void;
  readonly query: string;
  readonly selectedKey: string | undefined;
}

// The people and the agents under the field. It is as wide as the field, and stays where it is while the person types.
export function MentionList(props: MentionListProps): JSX.Element {
  const { field, hasPeople, hiddenPeopleCount, isEdit, onHover, onPick } = props;
  const { options, query, selectedKey } = props;
  const { people, status } = useProjectPeople();
  const list = useRef<HTMLDivElement>(null);
  const peopleCount = options.filter(({ choice }) => choice.kind === 'person').length;
  const isMiss = options.length === 0 && query !== '';
  const hasPeopleGroup = peopleCount > 0 || (hasPeople && query === '');

  // The focus stays in the field, so a screen reader finds the row through it.
  useEffect(() => {
    const { current: element } = field;
    // The list marks the row a moment later than this, so the key finds it.
    const row = list.current?.querySelector(`[data-value="${CSS.escape(selectedKey ?? '')}"]`);

    element?.setAttribute('aria-activedescendant', row?.id ?? '');
    element?.setAttribute('aria-controls', list.current?.id ?? '');

    return (): void => {
      element?.removeAttribute('aria-activedescendant');
      element?.removeAttribute('aria-controls');
    };
  });

  function describeNobody(): string {
    if (people !== null) {
      return 'Nobody else opened this project yet.';
    }

    return status === 'failed' ? PEOPLE_FAILED : PEOPLE_LOADING;
  }

  const rows = options.map((option) => (
    <CommandItem
      className="rounded-md py-1"
      key={option.key}
      value={option.key}
      onSelect={() => {
        onPick(option);
      }}
    >
      <MentionRow option={option} />
    </CommandItem>
  ));

  return (
    <Popover open>
      <PopoverContent
        align="start"
        anchor={() => field.current?.closest('[data-slot=input-group]') ?? null}
        className="w-(--anchor-width) p-0"
        finalFocus={false}
        initialFocus={false}
        onMouseDown={(event) => {
          // The field keeps the focus and the caret.
          event.preventDefault();
        }}
      >
        <Command
          label="People and agents"
          shouldFilter={false}
          value={selectedKey ?? ''}
          onValueChange={onHover}
        >
          <CommandList className="max-h-88" ref={list}>
            {isMiss && <MentionMiss isEdit={isEdit} query={query} />}

            {hasPeopleGroup && (
              <CommandGroup heading="People">
                {rows.slice(0, peopleCount)}
                {peopleCount === 0 && <p className="px-2 py-1 text-sm">{describeNobody()}</p>}

                {hiddenPeopleCount > 0 && (
                  <p className="px-2 py-1 text-xs text-muted-foreground">
                    {`${hiddenPeopleCount} more. Type a name to find them.`}
                  </p>
                )}
              </CommandGroup>
            )}

            {options.length > peopleCount && (
              <CommandGroup heading="Your agents">{rows.slice(peopleCount)}</CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
