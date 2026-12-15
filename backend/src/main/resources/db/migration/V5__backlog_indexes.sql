create index idx_story_project_state_rank on story (project_id, state, rank);
create index idx_feature_project_rank on feature (project_id, rank);
create index idx_acceptance_test_story_rank on acceptance_test (story_id, rank);
