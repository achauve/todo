-- Data model (docs/adr/0001-data-model.md). Rules of every synchronised table:
--   * the primary key is a UUID generated on the device, never by the server;
--   * rows are never physically deleted: `deleted_at` marks a deletion;
--   * `created_at`, `updated_at` and `server_version` are set by the server;
--   * a conflict overwrites nothing: the version that arrives second is kept
--     in a copy flagged by the `conflict_*` columns.

-- Global change counter: each write gives the row a new `server_version`.
create sequence sync_version_seq as bigint;

create function set_sync_columns() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  new.server_version := nextval('sync_version_seq');
  return new;
end;
$$;

-- Adds the sync columns, their constraint, index and trigger to a table, so
-- that the synchronised tables cannot drift apart.
create function add_sync_columns(target regclass) returns void
language plpgsql as $$
declare
  table_name text := (select relname from pg_class where oid = target);
begin
  execute format($sql$
    alter table %1$s
      add column created_at timestamptz not null default now(),
      add column updated_at timestamptz not null default now(),
      add column server_version bigint not null,
      add column deleted_at timestamptz,
      add column conflict_of uuid references %1$s (id),
      add column conflict_kind text,
      add column conflict_at timestamptz,
      add constraint %2$I check (
        -- not in conflict
        (conflict_kind is null and conflict_of is null and conflict_at is null)
        -- copy: the version set aside, next to its original
        or (conflict_kind is not null and conflict_kind = 'edit'
          and conflict_of is not null and conflict_at is not null)
        -- row kept despite a deletion made on another device
        or (conflict_kind is not null and conflict_kind = 'delete'
          and conflict_of is null and conflict_at is not null)
      )
  $sql$, target, table_name || '_conflict_marker');

  execute format(
    'create index %I on %s (server_version)',
    table_name || '_server_version_idx', target
  );
  execute format(
    'create trigger %I before insert or update on %s
       for each row execute function set_sync_columns()',
    table_name || '_sync_columns', target
  );
end;
$$;

create table projects (
  id uuid primary key,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  space text not null check (space in ('pro', 'perso')),
  archived boolean not null
);
select add_sync_columns('projects');

create table todos (
  id uuid primary key,
  title text not null check (char_length(btrim(title)) between 1 and 300),
  note text check (char_length(note) between 1 and 10000),
  space text check (space in ('pro', 'perso')),
  -- Deferred: a sync may insert the todo before its project, as long as the
  -- transaction ends consistent.
  project_id uuid references projects (id) deferrable initially deferred,
  planned_on date,
  due_on date,
  status text not null check (status in ('open', 'waiting', 'done')),
  status_at timestamptz not null,
  noted_at timestamptz not null,
  -- A todo in a project takes the space of the project and holds none.
  constraint todos_space_or_project check ((space is null) <> (project_id is null))
);
select add_sync_columns('todos');
create index todos_project_id_idx on todos (project_id);
