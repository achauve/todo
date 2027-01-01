/**
 * Catalogue of the synchronised tables: the single description that the
 * Dexie schema is generated from, and that the tests check the Zod schemas
 * and the Postgres migrations against.
 */

export type ColumnType =
  "uuid" | "text" | "boolean" | "date" | "timestamp" | "bigint";

/**
 * What happens when two devices change the same column without knowing of
 * each other (docs/adr/0001-data-model.md, applied by the sync, ticket #11):
 * - "duplicate": the version that arrives second is kept in a flagged copy;
 * - "last-gesture-wins": the most recent gesture wins, without a copy.
 */
export type ConflictPolicy = "duplicate" | "last-gesture-wins";

export interface ColumnDef {
  type: ColumnType;
  nullable: boolean;
  /** Table referenced by this identifier. */
  references?: string;
  /** Indexed in the local database (Dexie). */
  indexed?: boolean;
  /** "duplicate" when left out. */
  conflict?: ConflictPolicy;
  /** For "last-gesture-wins": the column that holds the time of the gesture. */
  gestureTime?: string;
  /**
   * The columns of a table that share this name are one value in several
   * columns: always written, sent and settled together.
   */
  together?: string;
}

export interface TableDef {
  /** Business columns, without the sync columns. */
  columns: Record<string, ColumnDef>;
}

/**
 * Columns of every synchronised table, as the server stores them.
 * A row never synchronised yet has none of `SERVER_ONLY_COLUMNS`.
 */
export const SYNC_COLUMNS = {
  id: { type: "uuid", nullable: false },
  createdAt: { type: "timestamp", nullable: false },
  updatedAt: { type: "timestamp", nullable: false },
  serverVersion: { type: "bigint", nullable: false },
  deletedAt: { type: "timestamp", nullable: true },
  conflictOf: { type: "uuid", nullable: true },
  conflictKind: { type: "text", nullable: true, indexed: true },
  conflictAt: { type: "timestamp", nullable: true },
} as const satisfies Record<string, ColumnDef>;

/** Sync columns that only the server writes. */
export const SERVER_ONLY_COLUMNS: readonly string[] = [
  "createdAt",
  "updatedAt",
  "serverVersion",
];

/** In dependency order: a table only references tables listed before it. */
export const TABLES = {
  projects: {
    columns: {
      name: { type: "text", nullable: false },
      space: { type: "text", nullable: false },
      /**
       * Not a time: archived on two devices, a project has the same value on
       * both sides, and no conflict.
       */
      archived: { type: "boolean", nullable: false },
    },
  },
  todos: {
    columns: {
      title: { type: "text", nullable: false },
      note: { type: "text", nullable: true },
      /** Null in a project, which gives its own: see `placeOf`. */
      space: { type: "text", nullable: true, together: "place" },
      projectId: {
        type: "uuid",
        nullable: true,
        references: "projects",
        indexed: true,
        together: "place",
      },
      plannedOn: { type: "date", nullable: true, indexed: true },
      dueOn: { type: "date", nullable: true, indexed: true },
      priority: { type: "text", nullable: true },
      status: {
        type: "text",
        nullable: false,
        indexed: true,
        conflict: "last-gesture-wins",
        gestureTime: "statusAt",
      },
      /** When the todo took its status, on the clock of the device. */
      statusAt: {
        type: "timestamp",
        nullable: false,
        conflict: "last-gesture-wins",
        gestureTime: "statusAt",
      },
      /** When the todo was noted, on the clock of the device. */
      notedAt: { type: "timestamp", nullable: false },
    },
  },
} as const satisfies Record<string, TableDef>;

/** Name of a table, the same in Dexie, in Postgres and in the sync. */
export type TableName = keyof typeof TABLES;

export const TABLE_NAMES = Object.keys(TABLES) as TableName[];

/** Every column of a table, sync columns first. */
export function allColumns(table: TableName): Record<string, ColumnDef> {
  return { ...SYNC_COLUMNS, ...TABLES[table].columns };
}

/** Postgres name of a column: `plannedOn` becomes `planned_on`. */
export function toSqlName(column: string): string {
  return column.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

/** Dexie stores: the primary key `id`, then the indexed columns. */
export function dexieStores(): Record<TableName, string> {
  return Object.fromEntries(
    TABLE_NAMES.map((table) => {
      const indexed = Object.entries(allColumns(table))
        .filter(([, column]) => column.indexed)
        .map(([name]) => name);
      return [table, ["id", ...indexed].join(", ")];
    }),
  ) as Record<TableName, string>;
}

/** The columns settled with this one as a single value (`together`), itself included. */
export function togetherWith(table: TableName, name: string): string[] {
  const columns: Record<string, ColumnDef> = TABLES[table].columns;
  const group = columns[name]?.together;
  if (group === undefined) return [name];
  return Object.keys(columns).filter(
    (other) => columns[other]!.together === group,
  );
}

/**
 * The column that holds the time of the gesture for a "last-gesture-wins"
 * column (itself, for the time), undefined for any other.
 */
export function gestureTimeOf(
  table: TableName,
  name: string,
): string | undefined {
  const columns: Record<string, ColumnDef> = TABLES[table].columns;
  return columns[name]?.gestureTime;
}
