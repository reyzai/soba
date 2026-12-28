import type { JSX, RefObject } from 'react';

import { Command, CommandGroup, CommandItem, CommandList } from '@soba/ui/components/ui/command';
import { Popover, PopoverContent } from '@soba/ui/components/ui/popover';
import { useEffect, useRef } from 'react';

import type { MentionOption, MentionOptions } from './mention-options.ts';

import { MentionMiss } from './mention-miss.tsx';
import { MentionRow } from './mention-row.tsx';

interface MentionListProps extends MentionOptions {
  readonly field: RefObject<HTMLElement | null>;
  readonly onHover: (index: number) => void;
  readonly onPick: (option: MentionOption) => void;
  readonly query: string;
  readonly selectedIndex: number | null;
}

// The people and the agents under the field. It is as wide as the field, and stays where it is while the person types.
export function MentionList(props: MentionListProps): JSX.Element {
  const { field, hiddenPeopleCount, onHover, onPick, options, query, selectedIndex } = props;
  const list = useRef<HTMLDivElement>(null);
  const peopleCount = options.filter(({ choice }) => choice.kind === 'person').length;
  const hasPeople = peopleCount > 0 || (options.length > 0 && query === '');

  // The focus stays in the field, so a screen reader finds the row through it.
  useEffect(() => {
    const row = list.current?.querySelector('[role=option][aria-selected=true]');

    field.current?.setAttribute('aria-activedescendant', row?.id ?? '');
    field.current?.setAttribute('aria-controls', list.current?.id ?? '');
  });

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
          value={options[selectedIndex ?? 0]?.key ?? ''}
          onValueChange={(key) => {
            onHover(options.findIndex((option) => option.key === key));
          }}
        >
          <CommandList className="max-h-88" ref={list}>
            {options.length === 0 && <MentionMiss query={query} />}

            {hasPeople && (
              <CommandGroup heading="People">
                {rows.slice(0, peopleCount)}

                {peopleCount === 0 && (
                  <p className="px-2 py-1 text-sm">Nobody else opened this project yet.</p>
                )}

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
