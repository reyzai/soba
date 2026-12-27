import type { VariantProps } from 'class-variance-authority';
import type { ReactElement } from 'react';

import { Input as InputPrimitive } from '@base-ui/react/input';

import { cn } from '#lib/utils';

import { inputVariants } from './input-variants';

// The native `size` attribute is a character count, so the variant takes the name.
type InputProps = Omit<InputPrimitive.Props, 'size'> & VariantProps<typeof inputVariants>;

export function Input({ className, size = 'default', ...props }: InputProps): ReactElement {
  return (
    <InputPrimitive
      data-slot="input"
      {...props}
      className={cn(inputVariants({ className, size }))}
    />
  );
}
