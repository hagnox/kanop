-- Comments on the pages of a documentation space belong to the space, not to a project: a comment has exactly one
-- container, like the page it is about.
alter table comment alter column project_id drop not null;
alter table comment add column space_id bigint;
alter table comment add constraint fk_comment_space foreign key (space_id) references doc_space (id)
    on delete cascade;
alter table comment add constraint ck_comment_one_container check (
    (case when project_id is null then 0 else 1 end) + (case when space_id is null then 0 else 1 end) = 1);
create index idx_comment_space on comment (space_id);
