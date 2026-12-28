import type { VariantProps } from 'class-variance-authority';
import type { ReactElement } from 'react';

import { Toolbar as ToolbarPrimitive } from '@base-ui/react/toolbar';

import { buttonVariants } from '#components/ui/button';
import { cn } from '#lib/utils';

type ToolbarButtonProps = ToolbarPrimitive.Button.Props & VariantProps<typeof buttonVariants>;

export function Toolbar(props: ToolbarPrimitive.Root.Props): ReactElement {
  return <ToolbarPrimitive.Root data-slot="toolbar" {...props} />;
}

// A disabled one keeps the focus, so the keyboard does not lose its place.
export function ToolbarButton({
  className,
  size = 'default',
  variant = 'default',
  ...props
}: ToolbarButtonProps): ReactElement {
  return (
    <ToolbarPrimitive.Button
      data-slot="toolbar-button"
      {...props}
      className={cn(
        buttonVariants({ size, variant }),
        'aria-disabled:pointer-events-none aria-disabled:opacity-50',
        className,
      )}
    />
  );
}
