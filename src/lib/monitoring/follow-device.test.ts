import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { getLocalDb } from "@/lib/local-db/db";
import {
  applyRefusal,
  openDevice,
  readDeviceState,
  signOutDevice,
} from "@/lib/local-db/device";

import { followDevice } from "./follow-device";
import { attachMonitor, forgetDevice } from "./identity";
import { fakeMonitor } from "./testing";

const db = getLocalDb();
const SHORT = /^[0-9a-f]{8}$/;
let seen: (string | null)[];
let stop: () => void;

beforeEach(() => {
  seen = [];
  attachMonitor(
    fakeMonitor({
      identify: (device) => seen.push(device),
      forget: () => seen.push(null),
    }),
  );
  stop = followDevice();
});

afterEach(async () => {
  stop();
  forgetDevice();
  await db.meta.clear();
});

async function signIn(): Promise<string> {
  await openDevice(db, "camille@example.test");
  const state = await readDeviceState(db);
  if (state.lock !== "open") throw new Error("The device must be open");
  return state.signInId;
}

it("names the device while it is signed in, and another way at each sign-in", async () => {
  await signIn();
  await vi.waitFor(() => expect(seen).toEqual([expect.stringMatching(SHORT)]));
  const first = seen[0];

  await signOutDevice(db);
  await vi.waitFor(() => expect(seen.at(-1)).toBeNull());

  await signIn();
  await vi.waitFor(() => expect(seen.at(-1)).toMatch(SHORT));
  expect(seen.at(-1)).not.toBe(first);
});

it("still names it when the server refuses the session", async () => {
  const signInId = await signIn();
  await vi.waitFor(() => expect(seen).toHaveLength(1));
  await applyRefusal(db, signInId, { wipe: false });
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(seen).toHaveLength(1);
});
