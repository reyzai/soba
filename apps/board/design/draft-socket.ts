import type { DraftServer } from './draft-server.ts';

// A connection of the board with no server behind it.
export class DraftSocket extends EventTarget {
  public binaryType: BinaryType = 'blob';
  public readyState: number = WebSocket.CONNECTING;

  public constructor(server: DraftServer) {
    super();

    queueMicrotask(() => {
      this.readyState = WebSocket.OPEN;
      this.dispatchEvent(new Event('open'));
      server.join(this);
    });
  }

  public readonly close = (): void => {
    this.readyState = WebSocket.CLOSED;
  };

  public readonly send = (): void => {
    // Nobody reads it.
  };
}
