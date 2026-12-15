-- An e-mail change waits for the link mailed to the new address: the account keeps its e-mail until then.
alter table app_user add column pending_email varchar(255) null;

alter table account_token drop constraint ck_account_token_purpose;
alter table account_token add constraint ck_account_token_purpose
    check (purpose in ('PASSWORD_RESET', 'EMAIL_VERIFICATION', 'EMAIL_CHANGE'));