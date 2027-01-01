/**
 * What may be said of an error to Sentry: where it comes from, never
 * what it holds. The message of an error is not safe: a database error carries
 * the offending value in `message` and `detail` ("Key (email)=(...) already
 * exists"), and `hint` and `where` can repeat it. So the message is never read.
 */

export interface ErrorInfo {
  /** Name of the class of the error ("Error", "DatabaseError", "TypeError"). */
  error: string;
  /** Code of the error: the SQLSTATE of the database ("40001"), or "ECONNRESET". */
  code?: string;
  /** Names of objects of the schema, given by the database. */
  table?: string;
  column?: string;
  constraint?: string;
  /** Function of the database server that raised the error. */
  routine?: string;
}

const MAX_STACK_LINES = 30;
const IDENTIFIER = /^[A-Za-z0-9_$.-]{1,64}$/;
const CODE = /^[A-Za-z0-9_]{1,40}$/;
/** A frame of a stack: "    at name (file:line:column)" or "    at file:line:column". */
const FRAME = /^\s+at (?:.*? )?\(?([^\s()]+):(\d+):(\d+)\)?$/;

function readText(source: object, key: string): string | undefined {
  const value = (source as Record<string, unknown>)[key];
  return typeof value === "string" ? value : undefined;
}

/** The text of a name, when it has the shape of an identifier; else nothing. */
function identifier(value: string | undefined): string | undefined {
  return value !== undefined && IDENTIFIER.test(value) ? value : undefined;
}

/**
 * The frames of the stack, as lines of a stack, with the whole paths: Sentry
 * finds the source map of a frame by the file it names. The first lines of a
 * stack are the message, which may hold anything: it is cut out by its text,
 * and a line is kept only if it has the shape of a frame.
 */
export function stackFrameLines(error: Error): string[] {
  const stack = typeof error.stack === "string" ? error.stack : "";
  const { message } = error;
  const start =
    typeof message === "string" && message !== "" ? stack.indexOf(message) : -1;
  return stack
    .slice(start === -1 ? 0 : start + message.length)
    .split("\n")
    .filter((line) => FRAME.test(line))
    .slice(0, MAX_STACK_LINES);
}

/** What an error is, and what the database says of where it comes from. */
export function describeError(error: unknown): ErrorInfo {
  if (typeof error !== "object" || error === null) {
    return { error: typeof error };
  }
  const info: ErrorInfo = {
    error: identifier(readText(error, "name")) ?? "Error",
  };
  const code = readText(error, "code");
  if (code !== undefined && CODE.test(code)) info.code = code;
  for (const key of ["table", "column", "constraint", "routine"] as const) {
    const name = identifier(readText(error, key));
    if (name !== undefined) info[key] = name;
  }
  return info;
}
