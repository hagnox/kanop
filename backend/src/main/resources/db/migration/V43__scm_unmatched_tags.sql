-- Tags of linked repositories that name no release yet are kept without a release, and linked when a release
-- with that name is created or renamed. Deleting a release leaves its tags unmatched instead of deleting them.
alter table scm_release_tag alter column release_id drop not null;
alter table scm_release_tag drop constraint fk_scm_release_tag_release;
alter table scm_release_tag add constraint fk_scm_release_tag_release
    foreign key (release_id) references project_release (id) on delete set null;
