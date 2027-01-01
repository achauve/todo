-- Priority of a todo (ticket #66). Null: an ordinary todo, as they all were.
alter table todos
  add column priority text check (priority in ('P0', 'P1', 'P2'));
