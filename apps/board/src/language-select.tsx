import type { JSX } from 'react';

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@soba/ui/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@soba/ui/components/ui/tooltip';
import { cn } from '@soba/ui/lib/utils';

import type { Language } from './languages.ts';

import { capsuleVariants } from './capsule-variants.ts';

const TRIGGER = (
  <SelectTrigger
    aria-label="Screen language"
    className={cn(capsuleVariants(), 'gap-1 pr-1.5 pl-2.5 text-xs font-medium')}
    size="sm"
  />
);

interface LanguageSelectProps {
  readonly languages: readonly Language[];
  readonly onValueChange: (value: string) => void;
  readonly value: string;
}

// The language of the pages. A menu has room for any number of them, and one language is no choice.
export function LanguageSelect({
  languages,
  onValueChange,
  value,
}: LanguageSelectProps): JSX.Element | null {
  const open = languages.find((language) => language.value === value);

  if (open === undefined || languages.length < 2) {
    return null;
  }

  return (
    <Select
      items={languages.map(({ name, value: code }) => ({ label: name, value: code }))}
      value={value}
      onValueChange={(picked) => {
        if (picked !== null) {
          onValueChange(picked);
        }
      }}
    >
      <Tooltip>
        <TooltipTrigger render={TRIGGER}>
          <SelectValue>{open.label}</SelectValue>
        </TooltipTrigger>

        <TooltipContent>{`Language: ${open.name}`}</TooltipContent>
      </Tooltip>

      <SelectContent align="end" alignItemWithTrigger={false} className="min-w-40">
        <SelectGroup>
          {languages.map((language) => (
            <SelectItem key={language.value} label={language.name} value={language.value}>
              <span lang={language.value}>{language.name}</span>
              <span className="ml-auto text-muted-foreground">{language.label}</span>
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
