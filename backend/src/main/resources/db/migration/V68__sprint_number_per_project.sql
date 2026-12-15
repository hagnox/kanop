-- Sprint number shown as "Sprint N" / S<N>: continuous over the project, never reused. order_number stays the
-- rank inside the release.
alter table sprint add column project_id bigint;
alter table sprint add column number int;

update sprint s set project_id = (select r.project_id from project_release r where r.id = s.release_id);

update sprint s set number = (
    select n.number from (
        select s2.id, row_number() over (partition by r.project_id
            order by r.order_number, r.id, s2.order_number, s2.id) as number
        from sprint s2 join project_release r on r.id = s2.release_id) n
    where n.id = s.id);

alter table sprint alter column project_id set not null;
alter table sprint alter column number set not null;
alter table sprint add constraint fk_sprint_project foreign key (project_id) references project (id) on delete cascade;
alter table sprint add constraint uk_sprint_project_number unique (project_id, number);

-- Last number given, so deleting the last sprint does not hand its number out again.
alter table project add column last_sprint_number int not null default 0;
update project p set last_sprint_number = coalesce((select max(s.number) from sprint s where s.project_id = p.id), 0);

update project_release r set order_number = (
    select n.rank from (
        select id, row_number() over (partition by project_id order by order_number, id) as rank
        from project_release) n
    where n.id = r.id);
alter table project_release add constraint uk_release_project_order unique (project_id, order_number);
