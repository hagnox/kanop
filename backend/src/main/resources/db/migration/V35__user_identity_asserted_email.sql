-- The e-mail the identity provider asserted at the last sign-in through this identity (OIDC: only when
-- email_verified; SAML: the configured attribute), lower case; mappings match {email} entries on it, never on
-- the address of the account, which nobody verified.
alter table user_identity add column asserted_email varchar(255) null;

create index idx_user_identity_asserted_email on user_identity (asserted_email);
