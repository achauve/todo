import { vi } from "vitest";

import { AUTH_PATHS } from "@/lib/auth/protocol";

type Answer = { status?: number; body?: unknown } | "offline";

/**
 * Replaces the sign-in routes: each call takes the next answer of its route,
 * the last one again when there is no other.
 */
export function mockRoutes(
  answers: Partial<Record<keyof typeof AUTH_PATHS, Answer[]>>,
) {
  const fetchMock = vi.fn(async (path: string, init: RequestInit) => {
    void init;
    const name = (Object.keys(AUTH_PATHS) as (keyof typeof AUTH_PATHS)[]).find(
      (key) => AUTH_PATHS[key] === path,
    )!;
    const queue = answers[name] ?? ["offline"];
    const answer = queue.length > 1 ? queue.shift()! : queue[0]!;
    if (answer === "offline") throw new TypeError("offline");
    return Response.json(answer.body ?? {}, { status: answer.status ?? 200 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return {
    /** The bodies sent to a route. */
    sentTo: (name: keyof typeof AUTH_PATHS): unknown[] =>
      fetchMock.mock.calls
        .filter(([path]) => path === AUTH_PATHS[name])
        .map(([, init]) => JSON.parse(String(init.body))),
  };
}
