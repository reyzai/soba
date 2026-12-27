import type { ReactElement } from 'react';

import { Switch as SwitchPrimitive } from '@base-ui/react/switch';

import { cn } from '#lib/utils';

import { switchThumbVariants, switchVariants } from './switch-variants';

type SwitchProps = SwitchPrimitive.Root.Props & { readonly size?: 'default' | 'sm' };

export function Switch({ className, size = 'default', ...props }: SwitchProps): ReactElement {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      {...props}
      className={cn(switchVariants({ size }), className)}
      data-size={size}
    >
      <SwitchPrimitive.Thumb className={switchThumbVariants({ size })} data-slot="switch-thumb" />
    </SwitchPrimitive.Root>
  );
}
