import type { RefObject } from 'react';

import { useEffect, useRef } from 'react';

// Shows a picture of the memory in an image, and lets go of its address after that.
export function useImageSource(image: Blob | undefined): RefObject<HTMLImageElement | null> {
  const picture = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (image === undefined) {
      return undefined;
    }

    const url = URL.createObjectURL(image);

    picture.current?.setAttribute('src', url);

    return (): void => {
      URL.revokeObjectURL(url);
    };
  }, [image]);

  return picture;
}
