---
title: Apps
description: Switch the apps of a project on and off, what each app does, and what disabling keeps.
---

Apps add features to a project: forge automation, issue sync, a retrospective board, planning poker, draw.io
diagrams and pages linked to code. Each project chooses its apps: an app acts only once the
project enabled it. Without the app, the rest of the product keeps working.

## Switch an app on or off

Open **Apps**, under **Development** in the project sidebar. Each app shows its name, what it does, a link to its documentation and its state:

| State | Meaning |
| --- | --- |
| On | the project enabled the app: the app acts |
| Off | nobody enabled the app in this project |

![The Apps section of the project settings, with the forge automation app on](../../../../assets/screenshots/en/light/apps.png)

The Product Owner and the Scrum Master switch apps with **Enable** and **Disable**. The other members see the list
only, and an archived project cannot change its apps. A change shows at once in the other open pages of the
project.

Disabling an app deletes nothing. The app stops acting and its screens are hidden, but its settings and data
stay in the project, and enabling it again brings everything back as it was.

## Forge automation

The forge automation app runs the
[automatic transitions](/en/user-guide/repositories/#automatic-transitions): a new branch starts its story in a
Kanban project, and a merged pull or merge request or a closing keyword in a commit closes tasks and stories.

Without the app, forges still work: commits, branches, reviews, CI status and release tags are recorded and
shown on stories, tasks and releases. Only the state changes are left out. While the app is off, the
**Code** page hides the automatic transition rules and offers **Go to Apps**; the saved rules are kept. A rule
can always be turned off, but turning one on needs the app.

## Issue sync

The issue sync app keeps the issues of linked GitHub, GitLab, Gitea and Forgejo
repositories in step with their stories, in both directions: an opened issue becomes a sandbox story, a closed
one completes its story, and a story done in Kanop closes its issue. The sync is turned on per repository, see
[Issue sync](/en/user-guide/repositories/#issue-sync).

Without the app, issues can still be [imported](/en/user-guide/repositories/#import-issues) by hand. While it
is off, the **Sync issues** switches are hidden and issue events are ignored. Each repository keeps its setting and
syncs again once the app is on.

## Retrospective board

The retrospective app gives each sprint one board for its retrospective.
It exists in Scrum projects only, since a Kanban project has no sprint.
Open the sprint on the **Releases** tab and click **Retrospective board** in its details; the button shows to project
members while the app is on.

![A retrospective board with three columns, cards and votes](../../../../assets/screenshots/en/light/retrospective.png)

- The Product Owner or the Scrum Master opens the board of a sprint in progress or done with **Open the board**,
  and picks its **Columns**: Keep / Improve / Ideas (the default) or Start / Stop / Continue.
- Members add cards and vote; stakeholders only read the board.
- Each member has three votes per board, at most one per card, and can take a vote back. The board shows how
  many votes a card has, never who voted.
- A board holds at most 200 cards, and each member writes at most 30 of them.
- Cards and votes appear at once for everyone who has the board open.

Cards are anonymous. Nobody, administrators included, sees who wrote a card: not on the screen, in the API, the
MCP tools, the live updates or the logs. Your own cards carry a **Yours** badge, and you edit or delete them while
the board is open. The Product Owner and the Scrum Master can delete any card.

The Product Owner or the Scrum Master closes the board with **Close the board**. A closed board takes no more cards
or votes and stays readable. Closing adds a summary below the sprint's retrospective text: the three most voted
cards of each column, then the actions, in the language of the person who closes it. The text already there is
kept and stays editable. When the field would go over 10,000 characters, the card lines are shortened, never
the existing text or the actions.

The retrospective text of the sprint, on its **Notes** tab, stays editable without the app. While the
app is off, the boards are kept and hidden, and the board page links to **Project settings → Apps**.

### Turn a card into an action

While the board is open, the Product Owner or the Scrum Master turns a card into an action with **Make it an
action**:

- **Urgent task in the next sprint**, or **Recurrent task in the next sprint**: a task of the sprint that follows the
  board's sprint. That sprint must exist and must not be done: create it first if needed.
- **Story in the sandbox**: a suggested story, like one created from the backlog.

The task or story takes the start of the card as its name and the whole card as its description. Its creator
is the person who made the action, never the card's author, and the card then shows its key. A card becomes
one action only, and cannot be deleted once it has one. Deleting the task or the story later leaves the card
without action.

### What anonymity covers

Kanop never tells who wrote a card or who voted. Some things can still be seen or guessed:

- The Product Owner and the Scrum Master can delete every card, so their delete buttons point to nobody.
- In a very small team, cards and votes can be guessed from who was there, and cards stay in the order they were
  written.
- The author of a card is stored, so that they can edit it. An administrator with access to the database can
  read it.
- Deleting a user account removes its votes, on closed boards too.

## Planning poker

The planning poker app lets the team estimate a story together, in the same
room or not. Estimating a story alone, in its **Effort** field, works without the app.

| Who | What they do |
| --- | --- |
| Product Owner, Scrum Master | open a vote on an accepted or estimated story, reveal the cards, start a new round, set the agreed value as the estimate, close the vote |
| Scrum Master, team members | play a card of the project's scale, and change it until the reveal |
| Stakeholders, people outside the project | nothing: they do not see the votes |

Administrators lead a vote like the Product Owner, but play a card only when they are Scrum Master or
team member in the project.

A vote happens in the **Planning poker** tab of the story details, from the backlog, the planning, the task board
or the Kanban board, or from **Planning poker** in the story menu. In the backlog, the planning and the Kanban
board, a story with an open vote shows a ballot icon and opens on its vote.

![A team member's view of a vote: the deck, their card and who has voted](../../../../assets/screenshots/en/light/poker-vote.png)

1. The Product Owner or the Scrum Master clicks **Open a vote**. A story has one open vote at a time.
2. Each voter picks a card of the scale set in the project settings (Fibonacci 0 to 89, or whole numbers 0 to
   20), or `?` when they cannot tell. Everybody sees who has voted; only the voter sees their own card.
3. The person leading the vote clicks **Reveal the cards** when they want, whether everybody voted or not.
4. After the reveal, they set the agreed value as the story's estimate with **Set as estimate**, which closes
   the vote; the most played card is proposed. Or they start a **New round** after the discussion: everybody plays
   again, and the earlier rounds stay listed with their cards.

A vote can also be closed without an estimate with **Close the vote**; the cards of a round closed before its reveal stay hidden.
Closed votes stay listed under the vote, with their rounds and the estimate set.

![The facilitator's view after the second round](../../../../assets/screenshots/en/light/poker-reveal.png)

Every page open on the story follows the vote live. The live updates only say that the vote changed, never a
card or who acted. Before the reveal the team sees who has voted, but not when a voter changes their card.

A vote has at most 20 rounds: then set the estimate or close it. A story keeps its last 20 votes, and opening a
new one drops the oldest closed ones. When the story leaves the backlog (planned, started, sent back to the
sandbox), its open vote can only be closed. A member who loses the Scrum Master or Team member role during a
round loses their card at the reveal.

While the app is off, the tab is hidden and the votes are kept; enabling the app again shows them as they were.

## draw.io diagrams

The draw.io diagrams app lets the members who write documentation pages draw
diagrams in the [draw.io editor](/en/user-guide/docs/drawio/) and edit them later. The server must also have
draw.io set up, see [draw.io editor](/en/administration/drawio/).

Pages, Markdown, Mermaid diagrams, history, references, attachments and comments work without the app. While it is
off, the editor has no draw.io button. Diagrams drawn before are kept and still shown in the pages and in the
**Attachments** section, where they can be opened or deleted, but not added or replaced.

## Pages linked to code

The pages linked to code app links a documentation page to paths of a
GitHub, GitLab, Gitea or Forgejo repository of the project. A pull or merge request merged into the default
branch that changes one of these paths flags the page to review until someone marks it reviewed, see
[Pages linked to code](/en/user-guide/docs/code-links/).

While the app is off, merged requests no longer flag pages, write mode has no button to set or change a link,
and the docs space has no **To review** button. Links and pending reviews are kept: a page still shows its link
and its notice, and can be marked reviewed. Reading or removing a link works without the app.

Apps, retrospective boards and planning poker can also be driven from the API, see
[Forges and apps](/en/api/forges-and-apps/#apps).
