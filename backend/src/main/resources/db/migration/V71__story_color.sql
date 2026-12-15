-- Optional own colour of a story (#rrggbb), and the default a story template gives to the stories created from it.
alter table story add column color varchar(7);
alter table story_template add column color varchar(7);
