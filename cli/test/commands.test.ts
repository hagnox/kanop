// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { buildCommands, commandLabel, resolveCommand, singular } from '../src/commands.js';
import { TOOL_NAMES } from './fixtures.js';

/** Every tool of the catalogue and its command; users and scripts rely on these names, review any change. */
const EXPECTED_LABELS: Record<string, string> = {
  accept_story: 'story accept',
  activate_release: 'release activate',
  activate_sprint: 'sprint activate',
  activate_user: 'user activate',
  add_comment: 'comment add',
  apply_story_template: 'story-template apply',
  archive_project: 'project archive',
  autoplan_release: 'release autoplan',
  autoplan_sprint: 'sprint autoplan',
  change_project_team: 'project change-team',
  change_team_owner: 'team change-owner',
  close_release: 'release close',
  close_sprint: 'sprint close',
  confirm_forge_account: 'forge-account confirm',
  copy_recurrent_tasks: 'recurrent-task copy',
  copy_story: 'story copy',
  copy_task: 'task copy',
  create_acceptance_test: 'acceptance-test create',
  create_actor: 'actor create',
  create_board_column: 'board-column create',
  create_feature: 'feature create',
  create_project: 'project create',
  create_release: 'release create',
  create_sprint: 'sprint create',
  create_story: 'story create',
  create_story_branches: 'story-branch create',
  create_story_template: 'story-template create',
  create_tag: 'tag create',
  create_task: 'task create',
  create_team: 'team create',
  create_user: 'user create',
  delete_acceptance_test: 'acceptance-test delete',
  delete_actor: 'actor delete',
  delete_board_column: 'board-column delete',
  delete_comment: 'comment delete',
  delete_feature: 'feature delete',
  delete_project: 'project delete',
  delete_release: 'release delete',
  delete_scm_connection: 'scm-connection delete',
  delete_sprint: 'sprint delete',
  delete_story: 'story delete',
  delete_story_template: 'story-template delete',
  delete_tag: 'tag delete',
  delete_task: 'task delete',
  delete_team: 'team delete',
  close_poker_vote: 'poker-vote close',
  disable_app: 'app disable',
  enable_app: 'app enable',
  estimate_poker_vote: 'poker-vote estimate',
  estimate_story: 'story estimate',
  follow_story: 'story follow',
  generate_sprints: 'sprint generate',
  get_acceptance_test: 'acceptance-test get',
  get_actor: 'actor get',
  get_branding: 'branding get',
  check_branding_folder: 'branding check-folder',
  get_cumulative_flow: 'cumulative-flow get',
  get_current_user: 'current-user get',
  get_feature: 'feature get',
  get_kanban_metrics: 'kanban-metric get',
  get_parking_lot: 'parking-lot get',
  get_programmatic_access: 'programmatic-access get',
  disable_programmatic_access: 'programmatic-access disable',
  get_my_activity_unread_count: 'my-activity get-unread-count',
  get_my_daily_tasks: 'my-daily-task get',
  get_preferences: 'preference get',
  get_project: 'project get',
  get_project_preferences: 'preference get --project',
  get_project_team: 'team get --project',
  get_project_velocity: 'velocity get --project',
  get_release: 'release get',
  get_release_report: 'report get --release',
  get_scm_connection: 'scm-connection get',
  get_scm_rules: 'scm-rule get',
  get_scm_settings: 'scm-setting get',
  get_audit_settings: 'audit-setting get',
  get_assistant_settings: 'assistant-setting get',
  get_scripting_status: 'scripting get-status',
  get_sprint: 'sprint get',
  get_sprint_report: 'report get --sprint',
  get_story: 'story get',
  get_story_template: 'story-template get',
  get_tag_usage: 'tag get-usage',
  get_task: 'task get',
  get_team: 'team get',
  get_user: 'user get',
  import_forge_issues: 'forge-issue import',
  leave_team: 'team leave',
  link_forge_account: 'forge-account link',
  link_repository: 'repository link',
  list_acceptance_tests: 'acceptance-test list',
  list_actors: 'actor list',
  list_apps: 'app list',
  list_audit_events: 'audit-event list',
  export_audit_events: 'audit-event export',
  list_retrospectives: 'retrospective list',
  get_retrospective: 'retrospective get',
  open_retrospective: 'retrospective open',
  close_retrospective: 'retrospective close',
  add_retrospective_card: 'retrospective add-card',
  update_actor: 'actor update',
  update_retrospective_card: 'retrospective update-card',
  delete_retrospective_card: 'retrospective delete-card',
  update_tag: 'tag update',
  vote_retrospective_card: 'retrospective vote-card',
  unvote_retrospective_card: 'retrospective unvote-card',
  create_retrospective_action: 'retrospective-action create',
  list_doc_pages: 'doc-page list',
  get_doc_page: 'doc-page get',
  create_doc_page: 'doc-page create',
  update_doc_page: 'doc-page update',
  move_doc_page: 'doc-page move',
  delete_doc_page: 'doc-page delete',
  get_doc_page_section: 'doc-page get-section',
  get_doc_page_outline: 'doc-page get-outline',
  add_doc_page_section: 'doc-page add-section',
  replace_doc_page_fragment: 'doc-page replace-fragment',
  list_doc_page_versions: 'doc-page-version list',
  get_doc_page_version: 'doc-page-version get',
  compare_doc_page_versions: 'doc-page-version compare',
  restore_doc_page_version: 'doc-page-version restore',
  get_doc_page_code_link: 'doc-page get-code-link',
  set_doc_page_code_link: 'doc-page set-code-link',
  delete_doc_page_code_link: 'doc-page delete-code-link',
  mark_doc_page_reviewed: 'doc-page mark-reviewed',
  list_doc_page_reviews: 'doc-page-review list',
  resolve_doc_references: 'doc-reference resolve',
  list_doc_spaces: 'doc-space list',
  get_doc_space: 'doc-space get',
  create_doc_space: 'doc-space create',
  update_doc_space: 'doc-space update',
  delete_doc_space: 'doc-space delete',
  list_doc_space_members: 'doc-space-member list',
  set_doc_space_member: 'doc-space-member set',
  remove_doc_space_member: 'doc-space-member remove',
  list_item_doc_pages: 'item-doc-page list',
  list_board_columns: 'board-column list',
  list_comments: 'comment list',
  list_dev_links: 'dev-link list',
  list_features: 'feature list',
  list_forge_accounts: 'forge-account list',
  list_forge_issues: 'forge-issue list',
  list_git_tags: 'git-tag list',
  list_history: 'history list',
  list_kanban_stories: 'kanban-story list',
  list_members: 'member list',
  list_my_activities: 'my-activity list',
  list_my_forge_accounts: 'my-forge-account list',
  list_my_tasks: 'my-task list',
  list_projects: 'project list',
  list_releases: 'release list',
  list_repositories: 'repository list',
  list_scm_connections: 'scm-connection list',
  list_script_jobs: 'script-job list',
  list_script_runs: 'script-run list',
  list_sprint_tasks: 'task list --sprint',
  list_sprints: 'sprint list',
  list_stories: 'story list',
  list_story_followers: 'follower list --story',
  list_story_tasks: 'task list --story',
  list_story_templates: 'story-template list',
  list_tags: 'tag list',
  list_teams: 'team list',
  list_users: 'user list',
  mark_feature_done: 'feature mark-done',
  mark_my_activities_read: 'my-activity mark-read',
  mark_story_done: 'story mark-done',
  mark_story_undone: 'story mark-undone',
  move_board_column: 'board-column move',
  move_kanban_story: 'kanban-story move',
  move_task: 'task move',
  plan_story: 'story plan',
  preview_script_mapping: 'script-mapping preview',
  rank_acceptance_test: 'acceptance-test rank',
  rank_feature: 'feature rank',
  rank_story: 'story rank',
  rank_task: 'task rank',
  release_task: 'task release',
  reload_scripting: 'scripting reload',
  remove_forge_account: 'forge-account remove',
  remove_member: 'member remove',
  remove_team_member: 'team remove-member',
  reopen_feature: 'feature reopen',
  reopen_release: 'release reopen',
  reopen_sprint: 'sprint reopen',
  retry_script_job: 'script-job retry',
  return_story_to_sandbox: 'story return-to-sandbox',
  get_current_token: 'current-token get',
  revoke_current_token: 'current-token revoke',
  revoke_user_tokens: 'user revoke-tokens',
  run_script_mapping: 'script-mapping run',
  run_script_schedule: 'script-schedule run',
  search_items: 'item search',
  search_users: 'user search',
  set_member_roles: 'member set-roles',
  set_task_blocked: 'task set-blocked',
  set_team_member_role: 'team set-member-role',
  set_user_admin: 'user set-admin',
  set_user_enabled: 'user set-enabled',
  shift_story_to_next_sprint: 'story shift-to-next-sprint',
  split_story: 'story split',
  take_task: 'task take',
  test_assistant_connection: 'assistant-connection test',
  turn_story_into_feature: 'story turn-into-feature',
  turn_story_into_task: 'story turn-into-task',
  turn_task_into_story: 'task turn-into-story',
  unarchive_project: 'project unarchive',
  unfollow_story: 'story unfollow',
  unlink_forge_account: 'forge-account unlink',
  unlink_repository: 'repository unlink',
  unplan_release_stories: 'release unplan-stories',
  unplan_sprint_stories: 'sprint unplan-stories',
  unplan_story: 'story unplan',
  update_acceptance_test: 'acceptance-test update',
  update_acceptance_test_state: 'acceptance-test update-state',
  update_board_column: 'board-column update',
  update_comment: 'comment update',
  update_feature: 'feature update',
  update_preferences: 'preference update',
  update_profile: 'profile update',
  update_project: 'project update',
  update_project_preferences: 'project update-preferences',
  update_release: 'release update',
  update_scm_connection: 'scm-connection update',
  update_scm_rules: 'scm-rule update',
  update_scm_settings: 'scm-setting update',
  update_audit_settings: 'audit-setting update',
  update_assistant_settings: 'assistant-setting update',
  update_sprint: 'sprint update',
  update_story: 'story update',
  update_story_template: 'story-template update',
  update_task: 'task update',
  update_task_estimation: 'task update-estimation',
  update_task_state: 'task update-state',
  update_team: 'team update',
  update_user: 'user update',
  get_poker_vote: 'poker-vote get',
  list_poker_votes: 'poker-vote list',
  open_poker_vote: 'poker-vote open',
  play_poker_vote_card: 'poker-vote play-card',
  reveal_poker_vote: 'poker-vote reveal',
  start_poker_vote_round: 'poker-vote start-round',
  list_doc_attachments: 'doc-attachment list',
  get_doc_attachment: 'doc-attachment get',
  add_doc_attachment: 'doc-attachment add',
  replace_doc_attachment: 'doc-attachment replace',
  delete_doc_attachment: 'doc-attachment delete',
  list_attachments: 'attachment list',
  get_attachment: 'attachment get',
  add_attachment: 'attachment add',
  delete_attachment: 'attachment delete',
  set_my_photo: 'my-photo set',
  delete_my_photo: 'my-photo delete',
  list_project_invitations: 'project-invitation list',
  create_project_invitation: 'project-invitation create',
  delete_project_invitation: 'project-invitation delete',
  list_team_invitations: 'team-invitation list',
  create_team_invitation: 'team-invitation create',
  delete_team_invitation: 'team-invitation delete',
};

const commands = buildCommands(TOOL_NAMES.map((name) => ({ name })));
const labelOf = (name: string) => {
  const command = commands.find((c) => c.tool.name === name);
  return command ? commandLabel(command) : undefined;
};

describe('command naming', () => {
  it('maps the tools of the catalogue to their expected command', () => {
    const known = TOOL_NAMES.filter((name) => name in EXPECTED_LABELS);
    expect(Object.fromEntries(known.map((name) => [name, labelOf(name)]))).toEqual(EXPECTED_LABELS);
  });

  it('gives every tool of the catalogue a unique alias', () => {
    expect(commands).toHaveLength(TOOL_NAMES.length);
  });

  it('drops aliases claimed by two tools', () => {
    const clashing = buildCommands([{ name: 'list_stories' }, { name: 'list_story' }, { name: 'get_story' }]);
    expect(clashing.map((c) => c.tool.name)).toEqual(['get_story']);
  });

  it('singularizes plurals', () => {
    expect(['stories', 'tasks', 'class', 'classes', 'status', 'branches', 'wishes', 'boxes', 'settings'].map(singular)).toEqual([
      'story', 'task', 'class', 'class', 'status', 'branch', 'wish', 'box', 'setting',
    ]);
  });

  it('keeps a compound entity in one group', () => {
    const labels = buildCommands([{ name: 'get_story' }, { name: 'create_story_template' }, { name: 'get_story_template' }])
      .map(commandLabel);
    expect(labels).toEqual(['story get', 'story-template create', 'story-template get']);
  });

  it('qualifies only by an entity that has ids', () => {
    const labels = buildCommands([
      { name: 'reload_scripting' },
      { name: 'get_scripting_status' },
      { name: 'create_sprint' },
      { name: 'list_sprint_tasks', inputSchema: { properties: { sprintId: {} } } },
      { name: 'create_task' },
    ]).map(commandLabel);
    expect(labels).toEqual(['scripting reload', 'scripting get-status', 'sprint create', 'task list --sprint', 'task create']);
  });
});

describe('command resolution', () => {
  it('selects the team of a project with --project and a team by id otherwise', () => {
    expect(resolveCommand(commands, 'team', 'get', ['--project', 'KAN']).tool.name).toBe('get_project_team');
    expect(resolveCommand(commands, 'team', 'get', ['--team', '3']).tool.name).toBe('get_team');
  });

  it('selects the qualified tool from the id flag', () => {
    expect(resolveCommand(commands, 'task', 'list', ['--project', '1', '--sprint', '2']).tool.name).toBe('list_sprint_tasks');
    expect(resolveCommand(commands, 'task', 'list', ['--story-id=3']).tool.name).toBe('list_story_tasks');
  });

  it('asks for a qualifier when several tools share the alias', () => {
    expect(() => resolveCommand(commands, 'task', 'list', ['--project', '1'])).toThrow('task list needs --sprint or --story');
  });

  it('lists the verbs of a known group', () => {
    expect(() => resolveCommand(commands, 'sprint', 'nope', [])).toThrow(/verbs: .*activate/);
    expect(() => resolveCommand(commands, 'nope', 'list', [])).toThrow('unknown command nope');
  });
});
