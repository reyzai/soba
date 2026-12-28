import type { JSX } from 'react';

import { useId } from 'react';

interface SearchFieldProps {
  readonly label: string;
  readonly name: string;
  readonly value: string;
}

export function SearchField({ label, name, value }: SearchFieldProps): JSX.Element {
  const id = useId();

  return (
    <div className="flex grow basis-0 flex-col border-b border-quiet pb-2 max-md:basis-auto">
      <label className="text-quiet" htmlFor={id}>
        {label}
      </label>

      <input
        className="w-full rounded-md bg-transparent text-2xl font-semibold outline-offset-4 outline-action focus-visible:outline-2"
        defaultValue={value}
        id={id}
        name={name}
      />
    </div>
  );
}
