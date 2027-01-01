import { render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { attachMonitor } from "@/lib/monitoring/identity";
import { fakeMonitor } from "@/lib/monitoring/testing";

import ErrorPage from "./error";

afterEach(() => vi.unstubAllEnvs());

it("offers to load the page again, and hands the error to Sentry once", () => {
  const report = vi.fn();
  attachMonitor(fakeMonitor({ report }));
  const error = new Error("The local database cannot be read");
  const { rerender } = render(<ErrorPage error={error} />);
  rerender(<ErrorPage error={error} />);
  expect(screen.getByRole("button", { name: "Recharger" })).toBeVisible();
  expect(report.mock.calls).toEqual([[error]]);
});
