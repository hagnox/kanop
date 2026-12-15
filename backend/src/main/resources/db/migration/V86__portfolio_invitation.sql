-- Invitations to a portfolio (legacy Invitation type PORTFOLIO): business owner or portfolio stakeholder. One row per
-- address and portfolio, as for projects and teams, so an address is never invited with both roles at once.
alter table invitation add column portfolio_id bigint;
alter table invitation add column portfolio_role varchar(32);
alter table invitation add constraint fk_invitation_portfolio foreign key (portfolio_id) references portfolio (id) on delete cascade;
alter table invitation add constraint uk_invitation_portfolio_email unique (portfolio_id, email);
create index idx_invitation_portfolio on invitation (portfolio_id);

alter table invitation drop constraint ck_invitation_target;
alter table invitation add constraint ck_invitation_target check (
    (project_id is not null and project_role in ('PRODUCT_OWNER', 'STAKEHOLDER') and team_id is null
        and team_role is null and portfolio_id is null and portfolio_role is null)
    or (team_id is not null and team_role in ('SCRUM_MASTER', 'TEAM_MEMBER') and project_id is null
        and project_role is null and portfolio_id is null and portfolio_role is null)
    or (portfolio_id is not null and portfolio_role in ('BUSINESS_OWNER', 'STAKEHOLDER') and project_id is null
        and project_role is null and team_id is null and team_role is null));
