// @vitest-environment node
import { readdir } from "node:fs/promises";
import path from "node:path";

import { expect, it } from "vitest";

import { SCREENS } from "./screens.mjs";

it("keeps every page of src/app/ for offline use", async () => {
  const files = await readdir(path.join(import.meta.dirname, "../src/app"), {
    recursive: true,
  });
  const pages = files
    .filter((file) => path.basename(file) === "page.tsx")
    .map((file) =>
      path
        .dirname(file)
        .split(path.sep)
        // Neither the root nor a group of routes, such as (app), has a name.
        .filter((part) => part !== "." && !part.startsWith("("))
        .join("/"),
    )
    .map((page) => `/${page}`);
  expect(pages.sort()).toEqual([...SCREENS].sort());
});
