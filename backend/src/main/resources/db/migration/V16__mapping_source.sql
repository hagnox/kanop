alter table project_member add column source varchar(64) null;
alter table script_run add column summary varchar(1000) null;

create index idx_project_member_source on project_member (source);
