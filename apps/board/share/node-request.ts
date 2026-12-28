import type { IncomingMessage } from 'node:http';

export function toHeaders({ headersDistinct }: IncomingMessage): Headers {
  return new Headers(
    Object.entries(headersDistinct).flatMap(([name, values = []]) =>
      values.map((value): [string, string] => [name, value]),
    ),
  );
}

// The origin of the board, for a request that is already known to name this computer.
export function toOrigin({ headers: { host = '' } }: IncomingMessage): string {
  return `http://${host}`;
}

// A stream, so a limit can stop a body before it is in memory.
function toBody(request: IncomingMessage): ReadableStream<Uint8Array> {
  const chunks: AsyncIterator<Uint8Array> = request[Symbol.asyncIterator]();

  return new ReadableStream({
    pull: async (controller) => {
      const chunk = await chunks.next();

      if (chunk.done === true) {
        controller.close();
      } else {
        controller.enqueue(chunk.value);
      }
    },
  });
}

// The request as `fetch` knows it.
export function toFetchRequest(request: IncomingMessage): Request {
  const { headers, method = 'GET', url = '/' } = request;
  const hasBody = 'content-length' in headers || 'transfer-encoding' in headers;

  const init = {
    body: hasBody && method !== 'GET' && method !== 'HEAD' ? toBody(request) : null,
    // Node takes a stream as a body only with this option.
    duplex: 'half',
    headers: toHeaders(request),
    method,
  };

  return new Request(new URL(url, toOrigin(request)), init);
}
