---
title: Code (GitHub, GitLab, Gitea, Forgejo, Bitbucket Cloud)
description: Link GitHub, GitLab, Gitea, Forgejo and Bitbucket Cloud repositories to a project, see commits, branches and reviews on stories and tasks, create story branches, import issues into the sandbox and keep them in sync.
---

Link the project's repositories to see, on each story and task, the commits, branches and pull or merge requests
that mention it, in its **Development** tab. Kanop works with GitHub and GitLab, on their public instance or a
self-managed server, with your own Gitea or Forgejo server, and with Bitbucket Cloud. Bitbucket Data Center is
not supported.

Everything is on the **Code** page, under **Development** in the project sidebar. The Product Owner and the
Scrum Master manage the connections, the repositories and the settings; the other members see the linked
repositories.

## Connect a forge

A connection holds the address of a forge and the secrets Kanop needs. **New connection** asks for:

- **Forge**: GitHub, GitLab, Gitea, Forgejo or Bitbucket Cloud.
- **Name**, shown in the lists.
- **Base URL**: empty for github.com, gitlab.com or bitbucket.org, otherwise the web address of your server, such as
  `https://git.example.org`. Gitea and Forgejo always need it. An administrator must allow the host on the
  Kanop server, see [Forges](/en/administration/forges/#allowed-hosts).
- **API token**: optional for public repositories; needed for private ones, to create branches and to comment.
- **Webhook secret**: at least 16 characters, the same value as in the forge webhook.

![New connection form for a Forgejo server, with the base URL required](../../../../assets/screenshots/en/light/scm-connection-form.png)

The API token depends on the forge:

| Forge | Token |
| --- | --- |
| GitHub | a fine-grained personal access token on the repositories; Issues: Read to [import issues](#import-issues), Read and write for the [issue sync](#issue-sync) |
| GitLab | a project or group access token with the Developer role and the `api` scope |
| Gitea, Forgejo | an access token of a user, preferably a bot account, with write access to the repositories and the scopes `write:repository` (branches and commit statuses), `write:issue` (comments, issues) and `read:user` (member accounts) |
| Bitbucket Cloud | a repository access token with Repositories: Write and Pull requests: Read, or an Atlassian API token written as `email:token`, where the email is that of the Atlassian account that owns the token, with the scopes `read:repository:bitbucket`, `write:repository:bitbucket`, `read:pullrequest:bitbucket` and, for member accounts, `read:user:bitbucket`. Bitbucket no longer offers app passwords |

Both secrets are stored encrypted and never shown again: the connection only says **API token set** and
**Webhook secret set**. Type a new value to replace one. The API token can be removed, the webhook secret only replaced.

Changing the scheme, host, port or path of the base URL deletes both secrets, so that a token given for one
server is never sent to another. The form warns you and asks before saving, unless you typed both secrets
again, then stays open for them: until a webhook secret is set, the forge's webhooks are refused. Renaming a
connection, or writing the same address differently (`https://GitLab.example.org:443/`), keeps them.

## Set up the webhook

**Webhook setup**, under a connection, shows its webhook URL, `<KANOP_PUBLIC_URL>/api/v1/scm/webhooks/<id>`, with
a copy button and the steps for the forge:

| | GitHub | GitLab | Gitea, Forgejo | Bitbucket Cloud |
| --- | --- | --- | --- | --- |
| Where | repository Settings, Webhooks, Add webhook | project Settings, Webhooks, Add new webhook | repository Settings, Webhooks, Add webhook, then Gitea or Forgejo | Repository settings, Webhooks, Add webhook |
| URL | Payload URL = the webhook URL, content type `application/json` | URL = the webhook URL | Target URL = the webhook URL, HTTP method POST, POST content type `application/json` | URL = the webhook URL |
| Secret | Secret = the webhook secret of the connection | a signing token (paste its `whsec_...` value as the webhook secret of the connection), or a secret token | Secret = the webhook secret of the connection | Secret = the webhook secret of the connection |
| Events | Pushes, Pull requests, Branch or tag creation or deletion; for the CI status, Check suites and Statuses; for the [issue sync](#issue-sync), Issues | Push events, Tag push events, Merge request events; for the CI status, Pipeline events; for the issue sync, Issues events | "Custom events": Create, Delete, Push, and under the pull request events Modification and Synchronized; for the CI status, Commit status on Gitea, the Workflow run events on Forgejo; for the issue sync, Issues | "Choose from a full list of triggers": Repository Push, Pull request Created, Updated, Merged and Declined; for the CI status, Build status created and Build status updated |

Kanop refuses a delivery whose signature does not match the webhook secret. A self-managed forge may block
webhooks to a local network, and a Gitea connection used with a Forgejo server misses the CI status of
Forgejo Actions: see [Forges](/en/administration/forges/#webhooks-on-the-forge-side).

On Bitbucket Cloud, one push can change several branches and tags, and Kanop records each of them. Bitbucket
lists at most the 5 most recent commits of each branch in a push, so the older commits of a larger push get no
link; their branch and pull request still do.

## Link repositories

Pick a connection, type the full path of the repository and click **Link repository**: `owner/name` on GitHub, Gitea and Forgejo,
`group/subgroup/name` on GitLab, `workspace/repository` on Bitbucket Cloud. Kanop checks that the forge knows
it. Only linked repositories feed the **Development** tab. Unlinking a repository, or deleting its connection,
removes its links from the stories and tasks; nothing changes on the forge.

## References

A commit message, a branch name, or the title or source branch of a pull or merge request points to a story or
a task through its reference. The **Reference format** settings decide what a reference looks like, with an example
as you type:

| Setting | Default | Example |
| --- | --- | --- |
| **Prefix** | the project key | `PAY` |
| **Story pattern** | `{prefix}-{uid}` | `PAY-42` |
| **Task pattern** | `{prefix}-T{uid}` | `PAY-T118` |

`{uid}` is the number of the story or task. References ignore case, and numbers that match no story or task
are ignored.

**Closing keywords** are the words that, placed just before a task reference, close the task when the matching
[automatic transition](#automatic-transitions) is on: `fixes PAY-T118` or `Closes: PAY-T118`. The list is a
setting too, up to 30 words; it starts with fixes, fixed, closes, closed, resolves, corrige, ferme and résout.

## Development tab

The **Development** tab of a story or a task lists what the linked repositories sent, newest first and grouped
as **Branches**, **Reviews** and **Commits**: the short commit hash, the review number or the branch name, its title, its
state (a review is Open, Merged or Closed; a deleted branch is Deleted), the repository, the author and the
date, with a link to the forge. The tab of a story also shows what mentions its tasks.

Anyone who can open a pull request or push to the repository can mention a reference, so Kanop names a Kanop
user as the author only when it can trust the link. Otherwise it shows the name sent by the forge with an
**Unverified** badge: such a link may come from an outside contributor, so check it on the forge before relying on
it.

| Link | Verified when |
| --- | --- |
| Commit | GitHub: the commit author is the account that pushed it, and that account's email or confirmed forge account is a member's. Gitea, Forgejo, Bitbucket Cloud: the commit author is the account that pushed it, and that account is a member's confirmed forge account; the commit email never counts, because these forges tie an address to an account without proof unless email confirmation is on. GitLab: the commit email is the pusher's, and it or the pusher's confirmed forge account is a member's |
| Branch | it was created by **Create branches**, or pushed or created by a member (by their email as above on GitHub and GitLab, or by their confirmed forge account). A branch first pushed by someone else becomes verified when a member pushes to it |
| Pull or merge request | the account that opened it is a member's confirmed forge account, or (GitLab) the email GitLab sends for it belongs to a member. GitHub, Gitea, Forgejo and Bitbucket Cloud send no email Kanop can trust, so their pull requests are verified only through a confirmed forge account |

### Member accounts

Each member links their GitHub, Gitea or Forgejo login, their GitLab username or their Bitbucket Cloud
Atlassian account ID in their profile, under [Forge accounts](/en/user-guide/account/#forge-accounts). A
linked account verifies nothing until the Product Owner or the Scrum Master confirms it: **Member accounts**,
under the connection, lists who linked which account, with **Confirm** and **Remove**. Confirm only an account you know
belongs to that member, for example one you gave access to the repository. The Product Owner and the Scrum
Master already hold the webhook secret, which can sign any delivery, so this confirmation gives nobody a new
way to pass as someone else.

Only the member, the Product Owner and the Scrum Master see a member's forge login; other members see the Kanop
author of a link. An account is matched by the forge's account id, so a renamed login keeps matching. A member
who leaves the project, or whose Kanop account is disabled, is no longer matched. One forge account can be
linked by one member per connection: if someone else already claims yours, ask the Product Owner or the Scrum
Master to remove that claim.

### CI status

A commit, and a pull or merge request through its latest commit, shows the result of its CI next to its state:
CI failed, running, pending, cancelled or passed, with a link to the result. Enable the CI events on the
webhook (see the table above). When several CI systems report on the same commit, the worst result is shown,
failed first. A result delivered late never replaces a newer one, and a new pipeline or workflow run replaces
the result of an older one. Kanop keeps results only for commits a link refers to.

For Gitea and Forgejo repositories, Kanop also reads the commit statuses from the forge, so a CI system that
reports through the status API, such as Woodpecker or Jenkins, shows too, and so do the job statuses Forgejo
Actions post. It follows a commit for 24 hours after it is linked: a status that arrives later is missed. See
[Forges](/en/administration/forges/#ci-statuses-from-gitea-and-forgejo).

## Branches and reviews

The **Branch name** setting is `feature/{ref}-{slug}` by default: `{ref}` is the story reference, `{uid}` its
number and `{slug}` its name in lower case. `{ref}` or `{uid}` is required, and the settings preview the name
for an example story.

**Create branches**, in the **Development** tab of a story or in its **...** menu, creates the story branch from the
default branch of each repository: the repositories of the story's tasks, set through
[story templates](/en/user-guide/story-templates/), or else every linked repository. The result lists each
branch as Created, Already exists or Failed with the reason, and the branches appear in the **Development** tab
at once. The Product Owner, the Scrum Master and the team members can create branches.

With **Comment on pull and merge requests** on (it is off by default), Kanop adds one comment to a pull or merge
request the first time it refers to a story: "Linked to Kanop:", with the product name of the
[branding](/en/administration/branding/) when there is one, then the reference of each story, linked to the
story. The comment never carries story names, because anyone who can read the pull or merge request can read
it, outsiders included on a public repository. The link opens only for people signed in to Kanop with access to
the project.

## Automatic transitions

Forge events can move stories and tasks for you. The rules belong to the [forge automation
app](/en/user-guide/apps/#forge-automation), which the project must enable; until then the section offers **Go to
Apps**, while links, CI status and release tags keep working. Each rule is off until the Product Owner or the Scrum
Master turns it on:

| Rule | What moves |
| --- | --- |
| A new branch starts its story | Kanban projects only: a story in a to-do column moves to the first in-progress column when a branch that refers to it is created (pushed, created on the forge, or by **Create branches**) |
| A closing keyword closes the task | a commit pushed to the default branch of the repository with a closing keyword just before a task reference moves the task to done |
| A merged pull or merge request closes its tasks | the tasks the request refers to in its title or source branch move to done when it is merged |
| A merged pull or merge request completes its stories | Scrum: a story in progress whose tasks are all done is marked done. Kanban: the story moves to the first done column |

Only a verified link moves an item, and the move is made as its author, with that author's own rights: a team
member closes their own or unassigned tasks, a stakeholder moves nothing. A move the board refuses (a sprint
not started, a story already done, a WIP limit reached, open tasks) or that the author could not make by hand is
skipped, never forced, and items only move forward. Each move shows in the **History** tab of the item with its
cause, for example "Automatic: review merged, acme/payments #12". Closing the last task of a Scrum story
completes the story, as when the task is moved by hand.

A Scrum story starts with its sprint, so a Scrum project does not show the branch rule. A value set while the
project was Kanban is kept and applies again if the project goes back to Kanban.

## Release tags

A tag pushed to a linked repository is linked to a release when its name follows the **Release tag name**
pattern, `v{version}` by default: tag `v1.2.0` goes to release `1.2.0`. The letters around `{version}` ignore case; the
release name must match exactly. Set the pattern under **Release tags**, with letters, digits, `.`, `_`, `/`, `-`
and `{version}` once. Members see the tags in the release details, with their repository and a link to the
forge. A tag changes nothing on stories and tasks: the commits it contains keep their own links.

The same version tagged in several repositories gives one tag each, and a deleted tag is unlinked. A tag that
names no release yet is kept, and appears as soon as a release takes that name: tag `v2.0.0` first, plan release
`2.0.0` later. Renaming a release links the tags of its new name; the tags of its old name, and those of a
deleted release, are kept for a release that takes the name again. Kanop keeps the 100 most recent of these
waiting tags per repository, and unlinking the repository drops all its tags. After a change of the pattern,
stored tags follow it when a release is next created or renamed, or when the tag is pushed again.

## Import issues

A team that keeps its backlog as GitHub, GitLab, Gitea or Forgejo issues can import them into the sandbox
instead of typing them again; Bitbucket Cloud is not supported. On the **Backlog** tab, the Product Owner or the
Scrum Master chooses **Import from forge**, in the **...** menu next to **New story**, and picks a linked
repository.
The dialog lists its open issues, 20 per page; it can show the closed ones or all of them, and filter on one
label. Tick the issues to import, up to 100 at a time across pages and filters, and click **Import**. Kanop reads
the issues with the connection's token and writes nothing back to the forge.

![The Import from forge dialog: issues of a linked repository, two selected, one already imported](../../../../assets/screenshots/en/light/issue-import.png)

Pull and merge requests are left out of the list, so a GitHub page can hold fewer issues, even none. Gitea and
Forgejo ignore a label filter that names a label the repository does not have, such as an organization label,
and send every issue: Kanop then keeps only those carrying the label, so the page can also come out short.

Each issue becomes a sandbox story created by you, as if you had typed it: same rights, notifications and
script hooks. The story takes:

| Story field | From the issue |
| --- | --- |
| Name | the title on one line, cut to 100 characters with "…"; when another story of the project already has that name, " (#12)" is added (the title is cut to make room) |
| Description | the body, then a blank line and the address of the issue; the body is cut with "…" so that the whole stays within 3000 characters and the address is always kept |
| Tags | the labels that match a tag of the project's catalogue (global or project tag, case ignored); other labels are dropped |
| Type | Defect when a label is `bug` (any case), otherwise User story |

The texts show in Kanop exactly as typed, without markup; control characters are dropped. Still, an imported
description comes from outside the team: on a public repository, anyone can open an issue. The story's
**Development** tab shows the issue it came from, with its author as a member only through a confirmed
[forge account](/en/user-guide/account/#forge-accounts), otherwise as the forge login with an Unverified
badge. Without the [issue sync](#issue-sync), Kanop does not follow the issue afterwards: closing it on the
forge changes nothing in Kanop.

An issue is imported once per project. The dialog marks the issues already imported with their story
("Imported as PAY-12"), and a second import skips them. Deleting the story lets the issue be imported again, and
so does unlinking and linking the repository again.

An import has limits:

- One import runs at a time in a project.
- It stops after about a minute; the issues it did not reach are reported as not imported, import them again.
- It stops at the first answer saying the forge refuses the token, cannot be reached or is not allowed on this
  server, and reports the remaining issues with that reason.
- A page too large to read, because of very long descriptions, is read again with fewer issues per page; an
  issue larger than 2 MB is not imported.

The message after an import counts the stories created, the issues already imported and the failures, with the
reason of each failure. Team members and stakeholders cannot import.

## Issue sync

The [issue sync app](/en/user-guide/apps/#issue-sync) keeps the issues of a
linked GitHub, GitLab, Gitea or Forgejo repository in step with their stories, for teams who keep working in
the forge. Bitbucket Cloud is not supported. Importing issues by hand works without the app.

While the app is on, the Product Owner or the Scrum Master turns on **Sync issues** in the row of the
repository. The other members see an **Issues synced** badge, which tells who turned the sync on and when. The webhook must
send the issue events: Issues on GitHub, Gitea and Forgejo, Issues events on GitLab (see
[Set up the webhook](#set-up-the-webhook)).

| On the forge | In Kanop |
| --- | --- |
| Issue opened | a sandbox story, made as an [import](#import-issues) makes it; an issue already imported is not imported again |
| Title or body edited | the story's name and description follow; when another story of the project has that name, ` (#12)` is added to it; a done story keeps its texts |
| Issue closed | Scrum: a story in progress in the running sprint is marked done. Kanban: the story moves to the first done column. A story in another state does not move. A GitHub issue closed as "not planned" changes nothing |
| Issue reopened | Scrum: a done story goes back to in progress. Kanban: the story moves to the first in-progress column |

The other way, a story that becomes done in Kanop closes its issues on the forge, and a story taken back from
done reopens them, whoever made the change: the board, a closing commit or the API. Kanop sends it after the
change is saved, with the token of the connection, which needs write access to issues: Issues: Read and write
on GitHub, the Reporter role at least on GitLab, `write:issue` on Gitea and Forgejo. A change that came from the
issue itself is not sent back. When the forge refuses or does not answer, the story keeps its new state, the
server logs the error, and the issue is not changed later.

Edits, closes and reopens apply to every story imported from the repository, including those imported before
the sync was on. An issue that was never imported changes nothing until it is opened again or imported.
Confidential GitLab issues are never synced.

The issue events act as the user who turned the sync on, because the people who open issues are often not
project members. The stories are created by that user, and the board rules and that user's rights apply; a
change they would be refused is skipped and logged. Closes and reopens show in the story history with a cause
such as "Automatic: issue closed, octo-org/backend #42". While that user's account is disabled, or the app is
off, the issue events are ignored. Turning the sync off and on again makes you the user it acts as; turning it
off deletes nothing.

The sync applies the events as they arrive and does not read the issue again:

- Events are applied in the order Kanop receives them. A late delivery, such as a redelivery or an older edit,
  can leave the story out of step with the issue: edit the issue again, or change the story by hand.
- The forge sends back the closes and reopens Kanop makes. A story closed, taken back and closed again within
  seconds can receive the late "reopened" of the first round and be taken back from done: complete it again.
- An event that fails in Kanop is logged and not retried. A close or reopen still waiting to be sent when the
  server stops is not sent.
- An issue already closed when its "opened" event is applied is imported into the sandbox and stays there.
- When the user the sync acts as loses the Product Owner or Scrum Master role, the sync keeps acting with the
  rights they still have, so most changes are skipped. Turn the sync off and on again.

The issue sync, the forge settings and the rules can also be driven from the API, see
[Forges and apps](/en/api/forges-and-apps/#forges).
