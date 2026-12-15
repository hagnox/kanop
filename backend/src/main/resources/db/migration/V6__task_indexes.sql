create index idx_task_story_state_rank on task (story_id, state, rank);
create index idx_task_sprint_type_state_rank on task (sprint_id, type, state, rank);
