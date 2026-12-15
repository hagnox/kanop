-- Planning a story did not renumber the backlog and accepting one gave it "backlog size + 1", so existing
-- backlogs (accepted and estimated stories) can start above 1, have gaps or share a rank. Renumber each
-- project's backlog from 1 in its current order, ties broken by id.
create table v31_backlog_rank (
    story_id bigint primary key,
    new_rank int not null
);

insert into v31_backlog_rank (story_id, new_rank)
select id, row_number() over (partition by project_id order by rank, id)
from story
where state in ('ACCEPTED', 'ESTIMATED');

update story set rank = (select r.new_rank from v31_backlog_rank r where r.story_id = story.id)
where id in (select story_id from v31_backlog_rank);

drop table v31_backlog_rank;
