# Migrations

One SQL file per change, named `0001_what_it_does.sql`, applied in the order of the names by `pnpm db:migrate`. Each file runs in its own transaction and is recorded in `schema_migrations`.

Take the number after the last one on `main`. If another migration was merged first, renumber yours: `pnpm db:migrate` refuses a migration that comes before one already applied. It also refuses a database that has a migration unknown to this folder.

A merged migration is never edited: add a new one.
