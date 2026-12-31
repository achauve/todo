-- Synchronisation (ticket #11, docs/adr/0002-sync-conflicts.md).

-- Advisory lock of the writers of synchronised rows. `server_version` is what
-- a device reads the changes from: "everything above the last one received".
-- A sequence hands out numbers before the transactions commit: without this
-- lock, a transaction with a lower number could commit after a device read
-- past it, and the device would never see its rows. With it, versions are
-- visible in the order of their numbers. It is taken here, not only by the
-- push, so that no writer can forget it (seed, future migration, psql).
create or replace function set_sync_columns() returns trigger
language plpgsql as $$
begin
  -- Same number as SYNC_LOCK in src/server/sync/push.ts.
  perform pg_advisory_xact_lock(7305111);
  new.updated_at := now();
  new.server_version := nextval('sync_version_seq');
  return new;
end;
$$;

-- One row per mutation processed, whatever its outcome: a device that did not
-- get the answer sends the mutation again, and it is never applied twice.
create table sync_mutations (
  -- Identifier given by the device.
  id uuid primary key,
  device_id uuid not null,
  -- Row the mutation was aimed at (name of the table in the catalogue).
  table_name text not null,
  row_id uuid not null,
  type text not null check (type in ('create', 'update', 'delete')),
  outcome text not null check (outcome in ('applied', 'conflict', 'rejected')),
  -- The conflict it caused, and the row that carries the mention.
  conflict_kind text check (conflict_kind in ('edit', 'delete')),
  conflict_row_id uuid,
  -- Why a rejected mutation was refused.
  reason text,
  -- When the gesture was made, on the clock of the device.
  acted_at timestamptz not null,
  received_at timestamptz not null default now(),
  constraint sync_mutations_conflict check (
    (outcome = 'conflict') = (conflict_kind is not null)
    and (conflict_kind is null) = (conflict_row_id is null)
  ),
  constraint sync_mutations_reason
    check ((outcome = 'rejected') = (reason is not null))
);
-- The copies made of a row for a device.
create index sync_mutations_copies_idx on sync_mutations (row_id, device_id)
  where conflict_kind = 'edit';

-- One row per synchronised row written by a mutation: "has another device
-- written this column since the version this one knew?".
create table sync_writes (
  -- Version the row received.
  server_version bigint primary key,
  mutation_id uuid not null
    references sync_mutations (id) deferrable initially deferred,
  device_id uuid not null,
  row_id uuid not null,
  type text not null check (type in ('create', 'update', 'delete')),
  -- Columns really changed, with the value written.
  fields jsonb not null,
  acted_at timestamptz not null
);
create index sync_writes_row_idx on sync_writes (row_id, server_version);
