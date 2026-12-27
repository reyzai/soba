import type { VariantProps } from 'class-variance-authority';
import type { ReactElement } from 'react';

import { Toggle as TogglePrimitive } from '@base-ui/react/toggle';

import { cn } from '#lib/utils';

import { toggleVariants } from './toggle-variants';

type ToggleProps = TogglePrimitive.Props & VariantProps<typeof toggleVariants>;

export function Toggle({
  className,
  size = 'default',
  variant = 'default',
  ...props
}: ToggleProps): ReactElement {
  return (
    <TogglePrimitive
      data-slot="toggle"
      {...props}
      className={cn(toggleVariants({ className, size, variant }))}
    />
  );
}
