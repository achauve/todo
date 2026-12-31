/** Devices and a server for the Postgres tests of the sync. */
import type { Client } from "pg";

import { migrate } from "@/db/migrate";
import { openTestDatabase } from "@/db/testing";
import { newId } from "@/lib/model/ids";
import { sampleProject, sampleTodo } from "@/lib/model/samples";
import type { Fields, Project, Todo } from "@/lib/model/schema";
import { TABLES, type TableName } from "@/lib/model/tables";
import type {
  MutationResult,
  PushResponse,
  PushedMutation,
} from "@/lib/sync/protocol";

import { readChanges } from "./pull";
import { processPush } from "./push";

/** Later than every gesture of the tests, unless they say otherwise. */
export const SERVER_NOW = new Date("2027-01-04T12:00:00.000Z");
/** A time of the day of the tests. */
export const at = (time: string) => `2027-01-04T${time}:00.000Z`;

export async function openSyncDatabase() {
  const { client, close } = await openTestDatabase();
  await migrate(client);
  return { client, close };
}

export async function inTransaction<T>(
  client: Client,
  run: () => Promise<T>,
  mode = "",
): Promise<T> {
  await client.query(`begin ${mode}`);
  try {
    const result = await run();
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}

function businessFields<Table extends TableName>(
  table: Table,
  row: Fields[Table],
): Record<string, unknown> {
  return Object.fromEntries(
    Object.keys(TABLES[table].columns).map((name) => [
      name,
      (row as Record<string, unknown>)[name],
    ]),
  );
}

type Rows = Map<string, Record<string, unknown>>;

/**
 * A device reduced to what the server sees of it: the rows it received, and
 * gestures it makes offline until `push`.
 */
export class TestDevice {
  readonly id = newId();
  readonly rows: Rows = new Map();
  private queue: PushedMutation[] = [];
  private cursor = 0;
  private known = 0;

  constructor(
    private readonly client: Client,
    readonly now = SERVER_NOW,
  ) {}

  private add(
    mutation: Pick<PushedMutation, "table" | "rowId" | "type" | "fields">,
    actedAt: string,
  ): string {
    const id = newId();
    const version = this.rows.get(mutation.rowId)?.serverVersion;
    this.queue.push({
      id,
      ...mutation,
      baseVersion: (version as number | undefined) ?? 0,
      knownVersion: this.known,
      actedAt,
    });
    return id;
  }

  createTodo(changes: Partial<Todo> = {}, actedAt = at("08:00")): string {
    const row = sampleTodo({ statusAt: actedAt, notedAt: actedAt, ...changes });
    const fields = businessFields("todos", row);
    this.add(
      { table: "todos", rowId: row.id, type: "create", fields },
      actedAt,
    );
    return row.id;
  }

  createProject(changes: Partial<Project> = {}, actedAt = at("08:00")): string {
    const row = sampleProject(changes);
    const fields = businessFields("projects", row);
    this.add(
      { table: "projects", rowId: row.id, type: "create", fields },
      actedAt,
    );
    return row.id;
  }

  update(
    table: TableName,
    rowId: string,
    fields: Record<string, unknown>,
    actedAt = at("10:00"),
  ): string {
    return this.add({ table, rowId, type: "update", fields }, actedAt);
  }

  edit(rowId: string, fields: Record<string, unknown>, actedAt?: string) {
    return this.update("todos", rowId, fields, actedAt);
  }

  setStatus(rowId: string, status: Todo["status"], actedAt: string): string {
    return this.edit(rowId, { status, statusAt: actedAt }, actedAt);
  }

  remove(rowId: string, actedAt = at("10:00"), table: TableName = "todos") {
    return this.add({ table, rowId, type: "delete", fields: {} }, actedAt);
  }

  private store(rows: PushResponse["rows"]): void {
    for (const row of Object.values(rows).flat()) {
      this.rows.set(row.id, row);
      this.known = Math.max(this.known, row.serverVersion ?? 0);
    }
  }

  /** Sends the queue. `loseAnswer`: the server did it, the device ignores it. */
  async push({ loseAnswer = false } = {}): Promise<PushResponse> {
    const response = await inTransaction(this.client, () =>
      processPush(this.client, {
        deviceId: this.id,
        mutations: this.queue,
        now: this.now,
      }),
    );
    if (loseAnswer) return response;
    this.queue = [];
    this.store(response.rows);
    return response;
  }

  async pull(): Promise<void> {
    for (;;) {
      const page = await inTransaction(
        this.client,
        () => readChanges(this.client, this.cursor),
        "isolation level repeatable read read only",
      );
      this.store(page.rows);
      this.cursor = page.cursor;
      this.known = Math.max(this.known, page.cursor);
      if (!page.hasMore) return;
    }
  }

  async sync(): Promise<MutationResult[]> {
    const { results } = await this.push();
    await this.pull();
    return results;
  }
}

/** The rows of a table as the server holds them, oldest version first. */
export async function serverTodos(client: Client): Promise<Todo[]> {
  const { rows } = await inTransaction(client, () =>
    readChanges(client, 0, 10_000),
  );
  return (rows.todos ?? []).toSorted(
    (a, b) => (a.serverVersion ?? 0) - (b.serverVersion ?? 0),
  );
}
