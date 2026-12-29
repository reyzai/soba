import { useEffect, useEffectEvent, useRef } from 'react';

interface AddressBoard {
  // The board that the page opens first.
  readonly firstName: string;
  // The board that the address names now.
  readonly readName: () => string;
  readonly onChange: (name: string) => void;
}

// The Back button changes the address before the page hears of it. A link to a page of the same board changes it too,
// and that is no change of the board. Answers how the page writes an address of its own.
export function useAddressBoard({
  firstName,
  onChange,
  readName,
}: AddressBoard): (name: string, address: string) => void {
  const lastName = useRef(firstName);

  const followAddress = useEffectEvent(() => {
    const name = readName();

    if (name !== lastName.current) {
      lastName.current = name;
      onChange(name);
    }
  });

  useEffect(() => {
    function onPopState(): void {
      followAddress();
    }

    globalThis.addEventListener('popstate', onPopState);

    return (): void => {
      globalThis.removeEventListener('popstate', onPopState);
    };
  }, []);

  return (name, address) => {
    lastName.current = name;
    history.pushState(null, '', address);
  };
}
