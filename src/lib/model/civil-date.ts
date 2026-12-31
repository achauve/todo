import { z } from "zod";

/**
 * A day without time or time zone, written "YYYY-MM-DD" everywhere: these
 * strings compare and sort as days do.
 */
export type CivilDate = string;

/** Postgres has no year 0. */
export const civilDateSchema = z.iso
  .date()
  .refine((value) => value >= "0001-01-01", "The year must be 1 or more");
