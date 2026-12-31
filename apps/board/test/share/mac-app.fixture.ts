import type { Server, Socket } from 'node:net';

import { once } from 'node:events';
import { createServer } from 'node:net';
import { createInterface } from 'node:readline/promises';
import { z } from 'zod';

type Json = z.core.util.JSONType;

// The Mac app, as an agent sees it: the socket that takes one request and gives one answer.
export class MacApp {
  readonly #answer: Json;
  readonly #requests: Json[] = [];
  readonly #server: Server;

  private constructor(answer: Json) {
    this.#answer = answer;

    this.#server = createServer({ allowHalfOpen: true }, (connection) => {
      this.#answerRequest(connection);
    });
  }

  public static async start(socket: string, answer: Json): Promise<MacApp> {
    const app = new MacApp(answer);

    app.#server.listen(socket);
    await once(app.#server, 'listening');

    return app;
  }

  public get requests(): readonly Json[] {
    return this.#requests;
  }

  public async stop(): Promise<void> {
    this.#server.close();
    await once(this.#server, 'close');
  }

  #answerRequest(connection: Socket): void {
    createInterface({ input: connection }).once('line', (line) => {
      this.#requests.push(z.json().parse(JSON.parse(line)));
      connection.end(`${JSON.stringify(this.#answer)}\n`);
    });
  }
}
