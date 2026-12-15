-- Identifier of the account in the directory that provisions it (SCIM externalId). Several accounts may have none.
alter table app_user add column external_id varchar(255);
alter table app_user add constraint uk_app_user_external_id unique (external_id);
