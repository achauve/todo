/**
 * Identifier of a row, created on the device: a row can be created offline,
 * so its identifier never comes from the server.
 */
export function newId(): string {
  return crypto.randomUUID();
}
