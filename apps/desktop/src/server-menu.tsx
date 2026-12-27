import type { JSX } from 'react';

import { Menu } from '@base-ui/react/menu';

const ITEM_CLASS_NAME =
  'flex h-6 items-center rounded-md px-2.5 text-body outline-none data-highlighted:bg-accent-fill data-highlighted:text-white';

export interface ServerMenuItem {
  readonly label: string;
  readonly onPress: () => void;
}

interface ServerMenuProps {
  readonly isOpen: boolean;
  readonly items: readonly ServerMenuItem[];
  readonly name: string;
  readonly onOpenChange: (isOpen: boolean) => void;
}

export function ServerMenu({ isOpen, items, name, onOpenChange }: ServerMenuProps): JSX.Element {
  return (
    <Menu.Root open={isOpen} onOpenChange={onOpenChange}>
      <Menu.Trigger
        aria-label={`More for ${name}`}
        className="mr-2.5 grid size-7 shrink-0 place-items-center rounded-full outline-accent-ring hover:bg-raised-hover focus-visible:outline-2 data-popup-open:bg-raised-hover"
      >
        <span className="size-4 bg-text-quiet mask-ellipsis" />
      </Menu.Trigger>

      <Menu.Portal>
        <Menu.Positioner align="end" className="z-10 outline-none" sideOffset={4}>
          <Menu.Popup className="flex min-w-36 flex-col rounded-xl bg-menu p-1.5 text-text shadow-menu outline-none">
            {items.map(({ label, onPress }) => (
              <Menu.Item key={label} className={ITEM_CLASS_NAME} onClick={onPress}>
                {label}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
