import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  OFFLINE_QUEUE_DB,
  attachMonitor,
  forgetDevice,
  forgetMonitoring,
  identifyDevice,
  lastForgetAt,
  noteGesture,
  noteNavigation,
  observeSync,
  reportError,
  requestInSync,
  shortDeviceId,
} from "./identity";
import { fakeMonitor, queueSize, seedQueue } from "./testing";

const DEVICE = "3fa9c1d2";

const newMonitor = () => {
  const spies = { identify: vi.fn(), forget: vi.fn(), report: vi.fn() };
  return { ...fakeMonitor(), ...spies };
};

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://key@o0.ingest.example.test/1");
});

afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  forgetDevice();
  await new Promise((resolve) => {
    const request = indexedDB.deleteDatabase(OFFLINE_QUEUE_DB);
    request.onsuccess = request.onerror = request.onblocked = resolve;
  });
});

describe("signing out", () => {
  it("empties the queue, while the connection of Sentry stays open", async () => {
    const sentry = await seedQueue(3);
    await forgetMonitoring();
    expect(await queueSize(sentry)).toBe(0);
    sentry.close();
  });

  it("creates no queue when there is none", async () => {
    await forgetMonitoring();
    const names = (await indexedDB.databases()).map(({ name }) => name);
    expect(names).not.toContain(OFFLINE_QUEUE_DB);
  });

  it("touches nothing without a project address", async () => {
    const sentry = await seedQueue(2);
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
    await forgetMonitoring();
    expect(await queueSize(sentry)).toBe(2);
    sentry.close();
  });

  it("does not fail on a queue that cannot be opened, nor wait for ever", async () => {
    const open = vi.spyOn(indexedDB, "open").mockImplementation(() => {
      throw new Error("refused");
    });
    await expect(forgetMonitoring()).resolves.toBeUndefined();

    vi.useFakeTimers();
    open.mockImplementation(() => ({}) as IDBOpenDBRequest);
    const done = forgetMonitoring();
    await vi.advanceTimersByTimeAsync(3000);
    await expect(done).resolves.toBeUndefined();
  });

  it("forgets the device, here and for a Sentry that starts later", async () => {
    const before = Date.now();
    const monitor = newMonitor();
    attachMonitor(monitor);
    identifyDevice(DEVICE);
    await forgetMonitoring();
    expect(monitor.forget).toHaveBeenCalledOnce();
    expect(lastForgetAt()).toBeGreaterThanOrEqual(before);

    const later = newMonitor();
    attachMonitor(later);
    expect(later.identify).not.toHaveBeenCalled();
  });
});

describe("the device", () => {
  it("is given to Sentry, started before or after", () => {
    const early = newMonitor();
    attachMonitor(early);
    identifyDevice(DEVICE);
    expect(early.identify).toHaveBeenCalledWith(DEVICE);

    const late = newMonitor();
    attachMonitor(late);
    expect(late.identify).toHaveBeenCalledWith(DEVICE);
  });

  it("is a short hash, always the same, and not the identifier", async () => {
    const id = "6b8a3f5e-9d2c-4c1b-8f7a-0e1d2c3b4a59";
    const short = await shortDeviceId(id);
    expect(short).toMatch(/^[0-9a-f]{8}$/);
    expect(id).not.toContain(short);
    expect(await shortDeviceId(id)).toBe(short);
    expect(await shortDeviceId("another")).not.toBe(short);
  });
});

describe("an error the application caught", () => {
  const error = new Error("The screen failed");

  /** The module as the page finds it, before the code of Sentry is loaded. */
  const beforeSentry = () => {
    vi.resetModules();
    return import("./identity");
  };

  it("waits for Sentry, unless the device signs out first", async () => {
    const monitor = newMonitor();
    const page = await beforeSentry();
    page.reportError(error);
    page.attachMonitor(monitor);
    expect(monitor.report.mock.calls).toEqual([[error]]);

    const signedOut = await beforeSentry();
    signedOut.reportError(error);
    signedOut.forgetDevice();
    signedOut.attachMonitor(monitor);
    expect(monitor.report).toHaveBeenCalledOnce();
  });

  it("is kept by nobody without a project address", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
    const monitor = newMonitor();
    const page = await beforeSentry();
    page.reportError(error);
    page.attachMonitor(monitor);
    expect(monitor.report).not.toHaveBeenCalled();
  });
});

it("never lets a failure of Sentry through", () => {
  const fail = () => {
    throw new Error("Sentry failed");
  };
  attachMonitor({
    identify: fail,
    forget: fail,
    report: fail,
    navigate: fail,
    gesture: fail,
    sync: fail,
    inSync: fail,
  });
  expect(() => {
    identifyDevice(DEVICE);
    reportError(new Error());
    noteNavigation("/", "push");
    noteGesture("update todos", 0);
    forgetDevice();
  }).not.toThrow();
});

describe("a sync that is observed", () => {
  const counts = { sent: 1, received: 2 };
  const broken = () => {
    throw new Error("Sentry failed");
  };

  it.each([
    ["observes it", fakeMonitor()],
    ["fails at once", fakeMonitor({ sync: broken, inSync: broken })],
    ["fails later", fakeMonitor({ sync: () => Promise.reject(new Error()) })],
    ["never calls it", fakeMonitor({ sync: () => {}, inSync: () => {} })],
  ])("runs once, with its own result, when Sentry %s", async (_, monitor) => {
    attachMonitor(monitor);
    const send = vi.fn(async () => "answer");
    const work = vi.fn(async () => {
      expect(await requestInSync(send)).toBe("answer");
      return counts;
    });
    expect(await observeSync(work)).toBe(counts);
    expect(work).toHaveBeenCalledOnce();
    expect(send).toHaveBeenCalledOnce();
  });

  it("fails with its own error", async () => {
    attachMonitor(fakeMonitor());
    const error = new Error("Sync stopped");
    await expect(observeSync(() => Promise.reject(error))).rejects.toBe(error);
  });
});
