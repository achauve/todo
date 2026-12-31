// @vitest-environment node
import { describe, expect, it } from "vitest";

import { requireDatabaseUrl } from "./connection";
import { formatFailure } from "./failure";
import { MigrationError, MigrationHistoryError } from "./migrate";

const HEADING = "Applying the migrations failed.";

describe("formatFailure", () => {
  it("names the migration and the safe facts, never the values", () => {
    const cause = Object.assign(
      new Error("duplicate key: camille@example.test"),
      {
        code: "23505",
        constraint: "todos_pkey",
        detail: "Key (id)=(camille@example.test) already exists.",
      },
    );
    expect(
      formatFailure(HEADING, new MigrationError("0042_example.sql", cause)),
    ).toBe(
      "Migration 0042_example.sql failed.\n  error: Error\n  code: 23505\n  constraint: todos_pkey",
    );
  });

  it("says which variable is missing", () => {
    let error: unknown;
    try {
      requireDatabaseUrl({});
    } catch (caught) {
      error = caught;
    }
    expect(formatFailure(HEADING, error)).toContain("DATABASE_URL is not set");
  });

  it("says why the history of the migrations does not fit", () => {
    const error = new MigrationHistoryError("Unknown: 0001_other.sql.");
    expect(formatFailure(HEADING, error)).toBe(
      `${HEADING}\n  Unknown: 0001_other.sql.`,
    );
  });

  it("copes with something that is not an error", () => {
    expect(formatFailure(HEADING, "password=hunter2")).toBe(
      `${HEADING}\n  error: string`,
    );
  });
});
