-- The user whose storage a file counts against: whoever uploaded it, or whoever imported the project it came
-- with, which is not always its author.
alter table item_attachment add column charged_to_id bigint;
alter table item_attachment add constraint fk_item_attachment_charged_to foreign key (charged_to_id)
    references app_user (id) on delete set null;
update item_attachment set charged_to_id = created_by_id;
create index ix_item_attachment_charged_to on item_attachment (charged_to_id);

alter table doc_attachment add column charged_to_id bigint;
alter table doc_attachment add constraint fk_doc_attachment_charged_to foreign key (charged_to_id)
    references app_user (id) on delete set null;
update doc_attachment set charged_to_id = created_by_id;
create index ix_doc_attachment_charged_to on doc_attachment (charged_to_id);
