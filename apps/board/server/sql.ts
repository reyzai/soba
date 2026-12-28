export type SqlValue = number | string | null;

// What the threads need of a database. A board on a server has the SQLite of its Durable Object, and a board on a
// computer has the one of Node.
export interface Sql {
  readonly exec: <Row extends Record<string, SqlValue>>(
    query: string,
    ...bindings: SqlValue[]
  ) => Iterable<Row>;
}

export function readFirstRow<Row>(rows: Iterable<Row>): Row {
  const [row] = rows;

  if (row === undefined) {
    throw new Error('The database gave no row.');
  }

  return row;
}
