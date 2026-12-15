-- Tasks have no colour unless someone picks one. The legacy yellow default was stored on every
-- uncoloured task; a deliberately chosen yellow cannot be told apart from it, so both are cleared.
alter table task alter column color drop default;
alter table task alter column color drop not null;
update task set color = null where lower(color) = '#ffcc01';
update story_template_task set color = null where lower(color) = '#ffcc01';
