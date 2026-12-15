-- Header notifications: activities newer than this instant are unread for the user.
alter table app_user add column activities_read_at timestamp with time zone not null default current_timestamp;

create index idx_activity_project on activity (project_id, id);
