-- Failed password checks are throttled in memory per account and source address (S.10): an account is no longer
-- locked, so its tokens and single sign-on never depend on someone else's wrong passwords.
alter table app_user drop column failed_login_attempts;
alter table app_user drop column locked_until;
