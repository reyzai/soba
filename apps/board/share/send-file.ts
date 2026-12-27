import type { IncomingMessage, ServerResponse } from 'node:http';

import send from 'send';

const NOT_FOUND = 404;

interface FileOptions {
  // The path in the address of the file, and maybe a query after it.
  readonly file: string;
  readonly folder: string;
}

export function answerEmpty(response: ServerResponse, status: number): void {
  response.writeHead(status).end();
}

// Answers a request with a file of the folder. A file that is not there, or that a build takes away in the
// middle, ends this one answer and not the program.
export function sendFile(
  request: IncomingMessage,
  response: ServerResponse,
  { file, folder }: FileOptions,
): void {
  const [filePath = '/'] = file.split('?', 1);

  response.setHeader('cache-control', 'no-store');

  send(request, filePath, { cacheControl: false, etag: false, lastModified: false, root: folder })
    .on('directory', () => {
      answerEmpty(response, NOT_FOUND);
    })
    .on('error', ({ status }: { readonly status: number }) => {
      if (response.headersSent) {
        response.destroy();
      } else {
        answerEmpty(response, status);
      }
    })
    .pipe(response);
}
