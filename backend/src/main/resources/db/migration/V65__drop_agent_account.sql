-- Agent accounts (V64) are withdrawn: people use Kanop through MCP and the CLI with their own personal access
-- tokens. Audit rows written for them are kept and read as token events, so the trail stays complete and every
-- stored action and target type still maps to a known value.
update audit_event
set action = case action when 'AGENT_CREATED' then 'TOKEN_CREATED' else 'TOKEN_REVOKED' end,
    detail = case when detail is null then 'agent account' else left(concat('agent account: ', detail), 500) end
where action in ('AGENT_CREATED', 'AGENT_REVOKED');

-- The old agent id would read as a personal access token id, which shares the same number space.
update audit_event set target_type = 'TOKEN', target_id = null where target_type = 'AGENT';

drop table if exists agent_account_project;
drop table if exists agent_account;
