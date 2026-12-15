-- A self-registered account stays pending until the link mailed to its address is followed. Accounts that exist
-- already, and the ones an administrator, the bootstrap or single sign-on creates, are not pending.
alter table app_user add column registration_pending boolean not null default false;

-- The single-use mailed links (password reset, e-mail verification) share one table, told apart by their purpose.
alter table password_reset_token rename to account_token;
alter table account_token rename constraint fk_password_reset_token_user to fk_account_token_user;
alter table account_token rename constraint uk_password_reset_token_hash to uk_account_token_hash;
alter table account_token add column purpose varchar(32) not null default 'PASSWORD_RESET';
alter table account_token add constraint ck_account_token_purpose
    check (purpose in ('PASSWORD_RESET', 'EMAIL_VERIFICATION'));
drop index idx_password_reset_token_user;
create index idx_account_token_user on account_token (user_id, purpose, created_at);
