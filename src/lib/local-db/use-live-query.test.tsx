import { render, screen } from "@testing-library/react";
import { Component, type ReactNode } from "react";
import { expect, it, vi } from "vitest";

import { getLocalDb, type LocalDb } from "./db";
import { useLiveQuery } from "./use-live-query";

function Show({ query }: { query: (db: LocalDb) => Promise<number> }) {
  return <p>{useLiveQuery(query) ?? "…"}</p>;
}

it("follows the database", async () => {
  const query = (db: LocalDb) => db.meta.count();
  render(<Show query={query} />);
  expect(await screen.findByText("0")).toBeVisible();
  await getLocalDb().meta.put({ key: "test", value: 1 });
  expect(await screen.findByText("1")).toBeVisible();
});

it("never gives the value of the query before", async () => {
  const first = async () => 1;
  const { rerender } = render(<Show query={first} />);
  expect(await screen.findByText("1")).toBeVisible();
  const second = async () => 2;
  rerender(<Show query={second} />);
  expect(screen.getByText("…")).toBeVisible();
  expect(await screen.findByText("2")).toBeVisible();
});

it("ends in the error page when the database cannot be read", async () => {
  class Boundary extends Component<{ children: ReactNode }> {
    state = { failed: false };
    static getDerivedStateFromError = () => ({ failed: true });
    render = () => (this.state.failed ? "error page" : this.props.children);
  }
  vi.spyOn(console, "error").mockImplementation(() => {});
  const query = () => Promise.reject(new Error("no database"));
  render(
    <Boundary>
      <Show query={query} />
    </Boundary>,
  );
  expect(await screen.findByText("error page")).toBeVisible();
  vi.restoreAllMocks();
});
