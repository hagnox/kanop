-- The automatic transition rules became the forge-automation app: a project that turned a rule on keeps it
-- working (while the licence allows the app) without anyone enabling the app again.
insert into project_app (version, created_at, updated_at, project_id, app_id, enabled)
select 0, current_timestamp, current_timestamp, s.project_id, 'forge-automation', true
from project_scm_settings s
where s.start_story_on_branch or s.close_tasks_on_merge or s.close_task_on_closing_commit
    or s.close_story_on_merge;
