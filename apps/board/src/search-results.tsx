import type { JSX } from 'react';

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@soba/ui/components/ui/command';
import { useState } from 'react';

import type { Stories } from './screens.ts';

import {
  FLOWS_TITLE,
  toFlowHref,
  toScreenHref,
  toStateHref,
  toTitle,
  visitPlace,
} from './place.ts';

interface SearchResultsProps {
  readonly onPick: () => void;
  readonly stories: Stories;
}

export function SearchResults({ onPick, stories }: SearchResultsProps): JSX.Element {
  const [text, setText] = useState('');
  const { flows, screens } = stories;
  const pages = screens.map(({ path, states }) => ({ states, title: toTitle(path) }));

  function pick(href: string): void {
    visitPlace(href);
    onPick();
  }

  return (
    <Command label="Search flows, pages and states">
      <CommandInput
        placeholder="Search flows, pages and states"
        value={text}
        onValueChange={setText}
      />

      <CommandList>
        <CommandEmpty>No flow, page or state has this name.</CommandEmpty>

        {flows.length > 0 && (
          <CommandGroup heading="Flows">
            {flows.map(({ name }) => (
              <CommandItem
                key={name}
                value={toTitle([FLOWS_TITLE, name])}
                onSelect={() => {
                  pick(toFlowHref(name));
                }}
              >
                {name}
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        <CommandGroup heading="Pages">
          {pages.map(({ title }) => (
            <CommandItem
              key={title}
              value={title}
              onSelect={() => {
                pick(toScreenHref(title));
              }}
            >
              {title}
            </CommandItem>
          ))}
        </CommandGroup>

        {/* Hundreds of states show only for a search. */}
        {text.trim() !== '' && (
          <CommandGroup heading="States">
            {pages.flatMap(({ states, title }) =>
              states.map(({ name }) => (
                <CommandItem
                  key={`${title} / ${name}`}
                  value={`${title} / ${name}`}
                  onSelect={() => {
                    pick(toStateHref(title, name));
                  }}
                >
                  {name}
                  <span className="truncate text-muted-foreground">{title}</span>
                </CommandItem>
              )),
            )}
          </CommandGroup>
        )}
      </CommandList>
    </Command>
  );
}
