alter table comment add column doc_page_id bigint;

alter table comment add constraint fk_comment_doc_page foreign key (doc_page_id) references doc_page (id) on delete cascade;

alter table comment drop constraint ck_comment_one_target;

alter table comment add constraint ck_comment_one_target check (
    (case when story_id is null then 0 else 1 end)
    + (case when task_id is null then 0 else 1 end)
    + (case when feature_id is null then 0 else 1 end)
    + (case when doc_page_id is null then 0 else 1 end) = 1);

create index idx_comment_doc_page on comment (doc_page_id);
