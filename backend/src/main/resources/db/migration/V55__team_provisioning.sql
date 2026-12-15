-- SCIM Groups: only the teams a directory created are groups, so a directory never renames or deletes a team
-- made in Kanop. externalId is the directory's own id of the group.
alter table team add column provisioned boolean not null default false;
alter table team add column external_id varchar(255);
alter table team add constraint uk_team_external_id unique (external_id);
