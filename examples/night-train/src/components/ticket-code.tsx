import type { JSX } from 'react';

import { translate } from '#src/messages.ts';

/** The code for the attendant. It is a drawing, and no reader finds anything in it. */
export function TicketCode(): JSX.Element {
  return (
    <div className="size-36 rounded-xl bg-linen p-2.5 text-on-lamp xl:size-44">
      <span className="sr-only">{translate('ticketCode')}</span>

      <svg aria-hidden="true" className="size-full" fill="currentColor" viewBox="0 0 25 25">
        <path d="M1 0h2v1h-2zM4 0h2v1h-2zM8 0h1v1h-1zM12 0h1v1h-1zM14 0h1v1h-1zM18 0h3v1h-3zM23 0h2v1h-2zM0 1h2v1h-2zM3 1h1v1h-1zM5 1h1v1h-1zM11 1h3v1h-3zM16 1h2v1h-2zM20 1h1v1h-1zM22 1h1v1h-1zM3 2h2v1h-2zM7 2h1v1h-1zM9 2h4v1h-4zM14 2h1v1h-1zM18 2h2v1h-2zM21 2h3v1h-3zM4 3h2v1h-2zM8 3h3v1h-3zM12 3h3v1h-3zM16 3h2v1h-2zM19 3h3v1h-3zM23 3h1v1h-1zM0 4h1v1h-1zM4 4h2v1h-2zM7 4h1v1h-1zM9 4h4v1h-4zM14 4h4v1h-4zM22 4h1v1h-1zM24 4h1v1h-1zM0 5h2v1h-2zM4 5h1v1h-1zM6 5h2v1h-2zM11 5h1v1h-1zM17 5h1v1h-1zM22 5h1v1h-1zM24 5h1v1h-1zM3 6h2v1h-2zM20 6h2v1h-2zM23 6h1v1h-1zM2 7h1v1h-1zM4 7h2v1h-2zM7 7h2v1h-2zM17 7h1v1h-1zM2 8h1v1h-1zM5 8h1v1h-1zM7 8h10v1h-10zM19 8h1v1h-1zM21 8h1v1h-1zM24 8h1v1h-1zM1 9h1v1h-1zM3 9h1v1h-1zM8 9h1v1h-1zM16 9h1v1h-1zM19 9h5v1h-5zM8 10h1v1h-1zM10 10h5v1h-5zM16 10h1v1h-1zM20 10h3v1h-3zM2 11h3v1h-3zM8 11h1v1h-1zM10 11h1v1h-1zM14 11h1v1h-1zM16 11h1v1h-1zM19 11h2v1h-2zM22 11h1v1h-1zM24 11h1v1h-1zM1 12h3v1h-3zM5 12h1v1h-1zM8 12h1v1h-1zM10 12h1v1h-1zM12 12h1v1h-1zM14 12h1v1h-1zM16 12h1v1h-1zM20 12h1v1h-1zM22 12h1v1h-1zM24 12h1v1h-1zM0 13h1v1h-1zM3 13h2v1h-2zM8 13h1v1h-1zM10 13h1v1h-1zM14 13h1v1h-1zM16 13h1v1h-1zM20 13h1v1h-1zM22 13h1v1h-1zM3 14h3v1h-3zM8 14h1v1h-1zM10 14h5v1h-5zM16 14h1v1h-1zM19 14h3v1h-3zM23 14h2v1h-2zM0 15h1v1h-1zM2 15h4v1h-4zM8 15h1v1h-1zM16 15h1v1h-1zM20 15h1v1h-1zM24 15h1v1h-1zM0 16h3v1h-3zM4 16h2v1h-2zM8 16h9v1h-9zM23 16h1v1h-1zM3 17h1v1h-1zM5 17h1v1h-1zM20 17h5v1h-5zM1 18h4v1h-4zM20 18h2v1h-2zM23 18h1v1h-1zM1 19h4v1h-4zM8 19h2v1h-2zM14 19h1v1h-1zM16 19h5v1h-5zM22 19h2v1h-2zM0 20h3v1h-3zM5 20h2v1h-2zM8 20h2v1h-2zM16 20h1v1h-1zM19 20h3v1h-3zM23 20h1v1h-1zM1 21h1v1h-1zM3 21h3v1h-3zM7 21h1v1h-1zM9 21h4v1h-4zM16 21h1v1h-1zM19 21h1v1h-1zM23 21h2v1h-2zM1 22h2v1h-2zM4 22h4v1h-4zM9 22h2v1h-2zM12 22h1v1h-1zM14 22h3v1h-3zM18 22h1v1h-1zM0 23h1v1h-1zM2 23h1v1h-1zM4 23h1v1h-1zM6 23h1v1h-1zM10 23h1v1h-1zM12 23h1v1h-1zM17 23h2v1h-2zM20 23h5v1h-5zM0 24h1v1h-1zM2 24h1v1h-1zM4 24h5v1h-5zM10 24h5v1h-5zM16 24h1v1h-1zM20 24h2v1h-2zM23 24h2v1h-2z" />
      </svg>
    </div>
  );
}
