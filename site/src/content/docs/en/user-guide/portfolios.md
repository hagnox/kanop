---
title: Portfolios
description: Follow several projects together, with the current release and sprint of each, their dates and their progress.
---

A portfolio groups projects that are followed together, for example a product and its mobile app, so you can see
where each one stands and whether their dates line up. **Portfolios**, in the top bar (in the navigation menu on
a phone), lists the portfolios you are a member of.

## Create a portfolio

**New portfolio** opens a dialog:

- **Key**: letters and digits, 10 at most, with at least one letter. Two portfolios cannot share a key.
- **Name**, and an optional **Description**.
- **Framework**: Scrum or SAFe.
- **Projects**: the projects you are the Product Owner of, 20 at most. A project belongs to one portfolio at most, so a
  project already in another portfolio is refused.

You become the business owner of the portfolio you create. The server can keep portfolio creation to
administrators; the dialog then says so when you save.

![Edit dialog of the Online shop portfolio, with its two projects](../../../../assets/screenshots/en/light/portfolio-edit.png)

## The portfolio page

The page shows a card per project with:

- its current release (the one in progress, or else the next one), with its points done out of the points planned;
- its current sprint in that release, with its stories done out of its stories.

Click a card to open its project. A project you have no access to says so instead of showing its plan.

![Online shop portfolio with the Webshop and Mobile app projects and their sprints in progress](../../../../assets/screenshots/en/light/portfolio.png)

## Dates and progress

With two projects or more, a notice above the cards compares their coming dates: the start and end of every release
and sprint that has not ended yet. It says until when the projects share the same dates, or names the projects out of
line with the others. Projects with no release or sprint to come are left out; with fewer than two such projects there
is nothing to compare, and the notice says so.

Below the cards, **Progress** draws a line per project: the points done in each sprint, on the sprint's start date. A
closed sprint counts its velocity, the sprint in progress the points of the stories done so far. Projects whose sprints
are aligned share their points on the axis. Kanban projects, and Scrum projects with no sprint started yet, have no
line and are listed under the chart. **Show data** opens the same figures as a table.

![Progress of the Online shop portfolio, one line per project](../../../../assets/screenshots/en/light/portfolio-progress.png)

## Roles

A business owner edits the portfolio with **Edit** and deletes it with **Delete**. Deleting a portfolio keeps its projects, outside
any portfolio. A stakeholder sees the page without these actions. An administrator can edit any portfolio.

A role in a portfolio also gives a role in its projects: a business owner is Product Owner of each of them, a
stakeholder is stakeholder. These roles do not appear in the project's member list, and they go away when the member
leaves the portfolio or the project leaves it.

## Members

**Members**, at the bottom of the page, lists the members with their role. A business owner changes a role in place and
removes a member after a confirmation. The last business owner cannot be removed nor made stakeholder: make another member business owner first.

To add someone, a business owner invites an email address as stakeholder or business owner. The invitation is mailed
when the server sends mail; otherwise its link is shown once, to pass on. The person joins the portfolio when they
accept it. Pending invitations are listed under the form and can be revoked.

![Members of the Online shop portfolio: Ines Moreau business owner, Paul Girard stakeholder, and the invitation form](../../../../assets/screenshots/en/light/portfolio-members.png)

A stakeholder sees the member list only. A business owner who makes themselves stakeholder confirms it first, then
loses the actions at once; one who leaves the portfolio goes back to the portfolio list.

Portfolios are also in the REST API (`/api/v1/portfolios`), in the MCP tools (`list_my_portfolios`,
`create_portfolio`, `update_portfolio`...) and in the CLI (`kanop my-portfolio list`, `kanop portfolio create`...). The
dates and the progress are `get_portfolio_alignment` and `get_portfolio_progress` (`kanop alignment get --portfolio`,
`kanop progress get --portfolio`).
