import { useEffect, useState } from 'react';

interface CopyToClipboard {
  // Whether the value reached the clipboard.
  copyToClipboard: (value: string) => Promise<boolean>;
  isCopied: boolean;
}

export function useCopyToClipboard({
  timeout = 2000,
  onCopy,
}: { onCopy?: (() => void) | undefined; timeout?: number } = {}): CopyToClipboard {
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    if (!isCopied || timeout === 0) {
      return undefined;
    }

    const timer = setTimeout(() => {
      setIsCopied(false);
    }, timeout);

    return (): void => {
      clearTimeout(timer);
    };
  }, [isCopied, timeout]);

  async function copyToClipboard(value: string): Promise<boolean> {
    if (!value) {
      return false;
    }

    try {
      await navigator.clipboard.writeText(value);
    } catch {
      return false;
    }

    setIsCopied(true);
    onCopy?.();

    return true;
  }

  return { copyToClipboard, isCopied };
}
