alter table project add column type varchar(16) not null default 'SCRUM';
alter table project add constraint ck_project_type check (type in ('SCRUM', 'KANBAN'));

update project set type = 'KANBAN'
where exists (select 1 from story where story.project_id = project.id and story.kanban_column_id is not null)
  and not exists (select 1 from sprint join project_release on sprint.release_id = project_release.id where project_release.project_id = project.id);
