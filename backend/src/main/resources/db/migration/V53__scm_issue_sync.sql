-- Issue sync of a linked repository (app issue-sync): on while issue_sync_by_id is set. Forge issue events
-- act as that user, so the sync stops when the account is deleted.
alter table scm_repository add column issue_sync_by_id bigint;
alter table scm_repository add column issue_sync_since timestamp with time zone;
alter table scm_repository add constraint fk_scm_repository_issue_sync_by foreign key (issue_sync_by_id)
    references app_user (id) on delete set null;

-- A story completed or reopened by its issue records the issue as the cause.
alter table activity drop constraint ck_activity_cause;
alter table activity add constraint ck_activity_cause check (cause in ('SPRINT_STARTED', 'SPRINT_CLOSED',
    'SPRINT_DELETED', 'RELEASE_DELETED', 'FORGE_BRANCH_CREATED', 'FORGE_REVIEW_MERGED', 'FORGE_CLOSING_COMMIT',
    'FORGE_ISSUE_CLOSED', 'FORGE_ISSUE_REOPENED'));
