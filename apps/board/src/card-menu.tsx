import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@soba/ui/components/ui/dropdown-menu';

import type { SideBySide } from './view.ts';

import { cardButtonVariants } from './card-button-variants.ts';
import { config } from './config.ts';

interface SideBySideItem {
  // There is more than one to compare.
  readonly isShown: boolean;
  readonly label: string;
  readonly value: SideBySide;
}

function listSideBySideItems(hasVersions: boolean): readonly SideBySideItem[] {
  const items: readonly SideBySideItem[] = [
    { isShown: config.locales.length > 1, label: 'Languages', value: 'locale' },
    { isShown: true, label: 'Themes', value: 'theme' },
    { isShown: config.viewports.length > 1, label: 'Screen sizes', value: 'viewport' },
    { isShown: hasVersions, label: 'Versions', value: 'version' },
  ];

  return items.filter(({ isShown }) => isShown);
}

interface CardMenuProps {
  // The board knows how the state looked before.
  readonly hasVersions: boolean;
  readonly isInPresentation: boolean;
  readonly name: string;
  readonly onSideBySide: (sideBySide: SideBySide) => void;
  readonly onPresentationChange: (isInPresentation: boolean) => void;
}

// What a person does with one card and needs less often.
export function CardMenu({
  hasVersions,
  isInPresentation,
  name,
  onSideBySide,
  onPresentationChange,
}: CardMenuProps): JSX.Element {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`More for ${name}`} className={cardButtonVariants()}>
        <BoardIcon symbol="ellipsis" />
      </DropdownMenuTrigger>

      <DropdownMenuContent>
        <DropdownMenuCheckboxItem
          checked={isInPresentation}
          closeOnClick
          onCheckedChange={onPresentationChange}
        >
          In the presentation
        </DropdownMenuCheckboxItem>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuLabel>Side by side</DropdownMenuLabel>

          {listSideBySideItems(hasVersions).map(({ label, value }) => (
            <DropdownMenuItem
              key={value}
              onClick={() => {
                onSideBySide(value);
              }}
            >
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
