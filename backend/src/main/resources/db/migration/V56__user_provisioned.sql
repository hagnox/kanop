-- Accounts the directory manages (created over SCIM, or adopted with their own e-mail). The directory may change
-- the e-mail and the state of these accounts only.
alter table app_user add column provisioned boolean not null default false;
