-- A personal access token may be read only and limited to some projects. Existing tokens keep writing everywhere.
alter table personal_access_token add column access_level varchar(5) not null default 'WRITE';
alter table personal_access_token add constraint ck_personal_access_token_level check (access_level in ('READ', 'WRITE'));
-- Kept apart from the project rows: a limited token whose projects were all deleted must not reach every project.
alter table personal_access_token add column projects_limited boolean not null default false;

create table personal_access_token_project (
    token_id bigint not null,
    project_id bigint not null,
    constraint pk_personal_access_token_project primary key (token_id, project_id),
    constraint fk_personal_access_token_project_token foreign key (token_id)
        references personal_access_token (id) on delete cascade,
    constraint fk_personal_access_token_project_project foreign key (project_id)
        references project (id) on delete cascade
);

create index idx_personal_access_token_project_project on personal_access_token_project (project_id);
