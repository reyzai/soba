import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';

import type { Sql, SqlValue } from '#server/sql.ts';

// The SQLite of Node, in the form that a board on a server has.
export class NodeSql implements Sql {
  readonly #database: DatabaseSync;

  public constructor(database: DatabaseSync) {
    this.#database = database;
  }

  public exec<Row extends Record<string, SqlValue>>(
    query: string,
    ...bindings: SqlValue[]
  ): Iterable<Row>;

  public exec(query: string, ...bindings: SqlValue[]): Iterable<Record<string, SQLOutputValue>> {
    const statement = this.#database.prepare(query);

    // A migration is several statements, and a prepared one holds the first alone.
    if (statement.columns().length === 0 && bindings.length === 0) {
      this.#database.exec(query);

      return [];
    }

    return statement.all(...bindings);
  }

  // Keeps all changes of the callback, or none. Another program with the same file waits.
  public runTransaction<Result>(run: () => Result): Result {
    this.#database.exec('BEGIN IMMEDIATE');

    try {
      const result = run();

      this.#database.exec('COMMIT');

      return result;
    } catch (error) {
      this.#database.exec('ROLLBACK');

      throw error;
    }
  }
}
