# Migrations

One SQL file per change, named `0001_what_it_does.sql`, applied in the order of the names by `pnpm db:migrate`. Each file runs in its own transaction and is recorded in `schema_migrations`.

A merged migration is never edited: add a new one.
