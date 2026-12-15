-- Automatic transitions from forge events, each opted in by the project (all off by default).
alter table project_scm_settings add column start_story_on_branch boolean not null default false;
alter table project_scm_settings add column close_tasks_on_merge boolean not null default false;
alter table project_scm_settings add column close_task_on_closing_commit boolean not null default false;
alter table project_scm_settings add column close_story_on_merge boolean not null default false;

-- Why a state changed when the change was not a plain user action (a sprint started, a forge event...).
alter table activity add column cause varchar(32);
alter table activity add column cause_label varchar(500);
alter table activity add constraint ck_activity_cause check (cause in ('SPRINT_STARTED', 'SPRINT_CLOSED',
    'SPRINT_DELETED', 'RELEASE_DELETED', 'FORGE_BRANCH_CREATED', 'FORGE_REVIEW_MERGED', 'FORGE_CLOSING_COMMIT'));
