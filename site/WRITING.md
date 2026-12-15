# Writing the site docs

The editorial guide of the Kanop documentation: the site pages under `src/content/docs/`, in English and in French,
and the READMEs of the repository. It records the decisions applied across the docs. When in doubt about tone, read
the Backlog page (`user-guide/backlog.md`) and Getting started (`getting-started.md`).

## Personality

Kanop's docs read as if the people who build it wrote them for colleagues they want to help: they know the
product, they know the daily work of a Scrum or Kanban team, and they explain things plainly. The warmth comes from
relevant explanations and from anticipating where the reader will hesitate, never from style effects.

- Sober, competent, accessible, kind. Confident without selling, direct without being curt.
- No jokes, anecdotes, interjections, rhetorical questions, exclamation marks, systematic encouragement or
  familiar phrasing. No marketing adjectives: prefer a fact to an adjective.
- Say why when it helps a decision: "The bundled database has no backups. Use a backed-up PostgreSQL server in production."

### Tone by audience

| Pages | Reader | Tone |
| --- | --- | --- |
| Home, README intro | Someone evaluating Kanop | What it is, who it is for, what you do with it, how to start. Usages, not an inventory. |
| Getting started | Someone installing it for the first time | One path to a working instance, then Peetic. Advanced details go to the admin pages, linked. |
| User guide | Team members, Product Owners, Scrum Masters | Task first: what it is for, when, where, how, what happens, which role. |
| Use cases | Teams and managers | A realistic situation, the steps in Kanop, the result. Link to the reference pages instead of repeating them. |
| Administration | Experienced administrators | Precise and technical: prerequisites, required and optional settings, consequences, security, how to check. |
| API, MCP, CLI, integrations | Developers | Directly usable: prerequisites and scopes, verified examples, expected results, relevant errors. |
| Module READMEs | Contributors | The module's role, how to build, run and test it, its particularities. No common template. |

## Charter

- Write for the person using Kanop, not for the person who built the feature. Start from what the reader wants
  to do (rank the backlog, split a story), not from what the screen contains. A section answers one question.
- Describe the product as it is, not the history of its stories. When a change lands, rewrite the paragraph it
  affects; do not append a sentence at the end. Never present a planned feature as available.
- Keep a rule or a limit only when it surprises or blocks the reader: ranking needs the filters cleared, a
  story cannot go back to the sandbox while a story that depends on it is accepted. Leave out what the reader
  sees for themselves or never notices: widths, truncation, tooltips, scrolling, rendering details, internal
  names, error codes (API pages excepted).
- Things shared by every page (header, sidebar, toolbar, "..." menu, live updates) are described once, on their
  own page, and linked from the others.
- One idea per paragraph, three to five sentences. If a sentence needs a parenthesis such as "(here New
  story)", rewrite it.
- Tables for states, settings and comparisons, numbered lists for procedures, bullets for menus and options,
  prose for the rest. No heading over a single short paragraph.
- Check every fact against the code or the running product before writing it: labels in
  `frontend/public/i18n/en.json` and `fr.json`, settings in `backend/src/main/resources/application.yml`, commands
  in `package.json`, `pom.xml` and `scripts/`. When cutting text, do not change a fact.
- Each page stands alone for a reader who arrives from a search engine: one line of context, links to what must
  be done first.

## Avoid over-correction

Natural docs have some variety. Do not force every page into one model.

- No "In this guide you will...", no definition at the top of every section, no "Next steps" on every page, no
  introduction and conclusion around every section.
- Do not turn every paragraph into a list, and do not shorten sentences until the text turns telegraphic.
- Keep an explanation that helps, even if it costs a sentence.
- Repeat the precise term rather than switch to a vaguer synonym: "story" stays "story", "access token" stays
  "access token".
- A sentence that is already clear, natural and accurate stays as it is.

## Pages, titles and descriptions

- Titles are short nouns or tasks, in sentence case: "Task board", "Single sign-on", "Démarrage". No slogans.
- The frontmatter `description` says what the reader finds or does on the page, in one sentence, without
  repeating the title. It is shown in search results.
- The first paragraph does not repeat the title or the description: it starts with the content.
- Keep headings stable. Other pages and the READMEs link to their anchors: before renaming one, search
  `site/src` and the READMEs for `#anchor`.

## Interface elements

- Use the labels exactly as the reader sees them, in the reader's language, from the i18n files.
- In bold: what the reader clicks or looks for on screen (buttons, tabs, menu entries, fields, dialogs). Select
  **New story**. A path through menus uses arrows: **Settings → Instance → Access**,
  **Paramètres → Mon compte → Jetons d'accès**.
- Plain: names in running text that are not something to click, such as a story state (the story is Accepted).
- Inline code for commands, variables, paths, endpoints, MCP tool names, ids and keys: `KANOP_PUBLIC_URL`,
  `POST /api/v1/projects/sample`, `create_sample_project`, `PETALICE2`.

## Procedures

- Number the steps; one action per step, imperative mood. Say where (page, menu, directory), with which role or
  account, and which values to replace (`<token>`, `a-database-password`).
- Put warnings before the action they concern. A destructive command or action (delete, revoke, reset, remove a
  volume, replace a key) never looks like an ordinary step: say what is lost and whether it can be undone.
- End with what the reader should see, or how to check it worked: a log line, a URL that answers, a screen.
- Commands must run as copied in the documented context. Never change a command without checking it.

## Examples and Peetic

Peetic is the sample project Kanop creates on demand (**Create a sample project**): a dating site for pets,
with two releases (Peetic core, Peetic premium), four features (Administration, Pet profile, Advertising,
Search), two actors, stories in every state, sprint 1 closed and sprint 2 in progress. Its texts are in
`backend/src/main/resources/sample-project/texts.properties` and `texts_fr.properties`; what sits in which sprint
and state is in `SampleProjectService.java`.

- Use Peetic as the common thread when it fits the feature: "Search profiles by breed", "Create a pet profile",
  the Pet owner actor.
- Never claim data exists in Peetic when it does not. A fictional example must read as an example, not as
  sample data.
- Prefer credible work situations (prepare a sprint, refine the backlog, split a story, report a defect, ship a
  release) to "Project A" or "Task 1".
- Screenshot captions describe the image as it is: most screenshots show a project called Payments.

## Starlight components

- Pages are Markdown (`.md`). Only the home pages are MDX. Do not convert a page to MDX: the screenshot and MCP
  plugins process Markdown only.
- Asides (`:::note`, `:::tip`, `:::caution`, `:::danger`) for what the reader must not miss: a security warning,
  a default that surprises, a destructive action. Two or three per page at most.
- Screenshots: `![alt](../../../../assets/screenshots/<lang>/light/<name>.png)`; the dark variant must exist.
  The alt text describes what the image shows.
- Link with descriptive text: "see [Mail](/en/administration/mail/)", never "click here".

## English

- Natural technical English, written for a reader who did not see the French page. Imperative in procedures,
  present tense, active voice.
- No "simply", "easily", "just", "seamless", "powerful", "leverage", "note that", "in order to".
- "email" in prose, sentence-case headings, straight quotes.

## French

Write the French page from the content, not by translating the English one sentence by sentence. Read it aloud:
if a French technical writer would not say it that way, rewrite it.

- "Vous", present tense, active voice. "Cliquez sur", "un clic sur", not "cliquer sur" at the start of a sentence.
- Avoid English constructions and literal translations: "fait la comptabilité", "face à la référence", "pull ou
  merge requests", "est retenu par vue", "range ses données", "allumez-les". Prefer the plain French verb (classer,
  proposer, garder, retirer, stocker, activer). Where the interface itself says "coupé" or "rallumé" for a switch,
  the page follows it.
- Keep the established Scrum and Kanban terms in English: backlog, sprint, story, release, Product Owner, Scrum
  Master, burndown, Definition of done.
- French typography: a space before `:`, `;`, `?`, `!`, quotes « like this », "e-mail" with a hyphen.

## Phrasing

| Avoid | Prefer |
| --- | --- |
| Kanop est une seule application, qui sert elle-même son interface web et range ses données dans PostgreSQL. | Kanop stocke ses données dans PostgreSQL et crée le schéma au premier démarrage. |
| Allumez-les dans Paramètres, Instance, Accès. | Activez-les dans **Paramètres → Instance → Accès**. |
| Passez à votre propre serveur PostgreSQL avant de compter dessus. | La base intégrée ne dispose pas de sauvegarde. Avant la mise en production, transférez les données sur un serveur PostgreSQL sauvegardé. |
| The web UI and your scripts use the same API. It lives under `/api/v1` and speaks JSON. | Scripts call the same API as the web UI, under `/api/v1`, in JSON. |
| la forge se prouve par le secret du webhook | la forge s'authentifie avec le secret du webhook |
| the customer of "As a customer…" | the pet owner of "As a pet owner, I can create a profile for my pet" (Peetic) |
| d'où le verrouillage de ces dates | Une fois le sprint activé, vous pouvez encore modifier sa date de fin. |
| Backlog, sprints, boards and documentation in one application you host, with an assistant and an MCP server that act within your own rights. | Backlog, sprints, boards and project docs in one application that runs on your own server. Ask the assistant how the sprint is going, or let it prepare the next changes for you to confirm. |
| The schema is created automatically: no SQL script to run. | Kanop creates the schema on first start. |
| Le guide crée Peetic en un clic. | Après la connexion, choisissez **Créer un projet d'exemple** pour ouvrir Peetic. |

## Before publishing

- [ ] Keep local edits in both languages. Check the release number in the root `pom.xml` and the archive layout in `scripts/release-build.sh`.
- [ ] Follow each path separately from a fresh terminal. Say which directory to use, when to open another terminal
      and which command to stop. Distinguish example IDs from project references.
- [ ] Check the built links and anchors in both languages, including links from the READMEs. Parse each JSON
      example on its own and label partial configurations.
- [ ] Every label checked in the i18n files, in both languages; UI elements in bold, paths with arrows.
- [ ] Every fact, command, variable, default and endpoint checked in the code or the configuration.
- [ ] The English and French pages carry the same facts; each reads on its own.
- [ ] Procedures say where, with which role, what to replace, and how to check the result; warnings come first.
- [ ] Examples use Peetic where it fits, and no invented sample data.
- [ ] No filler, marketing, rhetorical question or closing summary; the page does not follow a template for its
      own sake.
- [ ] Headings that other pages link to are unchanged; `npm run build` passes.
- [ ] The page reads well in the browser, in both themes and on a narrow screen: tables, code blocks, asides.

## Glossary

The French term is the one the interface shows; the English term is given next to it. Notes give the meaning
in Kanop and the variants to avoid. Add a row when a rewritten page settles a term.

### Concepts and roles

| English | French | Meaning in Kanop, labels, variants to avoid |
| --- | --- | --- |
| project; Scrum, Kanban | projet ; Scrum, Kanban | The project type, chosen at creation and changed on **General**. A Kanban project has no sprints. |
| team | équipe | A group of people working on one or more projects. Scrum Master and Team member are team roles, held in every project of the team. **Settings → My teams**. |
| portfolio | portefeuille | A group of projects followed together. Not "programme". |
| Business owner | Responsable métier | Portfolio role. Not "responsable de produit". |
| Product Owner, Scrum Master | Product Owner, Scrum Master | Never translated. |
| Team member, Stakeholder | Membre de l'équipe, Partie prenante | Product Owner and Stakeholder are given in one project; Team member comes from the team. |
| feature: Functional, Enabler | feature : Fonctionnelle, Technique (enabler) | Feature types. |
| WIP limit | limite WIP | Kanban columns. |
| documentation page, documentation space | page de documentation, espace de documentation | A space holds pages that belong to no project. |
| repository; Development (sidebar group, details tab) | dépôt ; Développement | Forge repositories linked on the **Code** page. |
| forge | forge | GitHub, GitLab, Gitea, Forgejo, Bitbucket Cloud. |
| scope (of a token) | portée | `kanop.api`, `kanop.mcp`. |

### Interface and workflow

| English | French | Meaning in Kanop, labels, variants to avoid |
| --- | --- | --- |
| story, user story | story (f.), des stories | Type labels: Story, Défaut, Technique. "User story" only in prose. |
| defect, technical | défaut, technique | |
| feature, Features (tab) | feature (f.), Features | Never "fonctionnalité" for this concept. "Fonctionnalités" is fine for the features of the product. |
| sandbox, Sandbox (view) | bac à sable, Bac à sable | |
| backlog | backlog (m.) | Views: Bac à sable, Backlog, Terminées, Toutes. |
| Suggested, Accepted, Estimated, Planned, In progress, Done | Suggérée, Acceptée, Estimée, Planifiée, En cours, Terminée | Story states. |
| acceptance test; To check, Failed, Success | test d'acceptation ; À vérifier, Échoué, Réussi | The story details tab is Tests. |
| New story, Import from forge | Nouvelle story, Importer depuis une forge | |
| Accept, Return to sandbox, Delete | Accepter, Renvoyer au bac à sable, Supprimer | Story menu. |
| Turn into feature, Turn into urgent task | Transformer en feature, Transformer en tâche urgente | Story menu. |
| Split, Copy | Découper, Copier | Story menu. |
| Accept all | Tout accepter | Several stories selected. |
| Move up, Move down | Monter, Descendre | |
| Clear filters | Effacer les filtres | |
| List, Small notes, Large notes | Liste, Petits post-its, Grands post-its | Display modes. |
| Former members | Anciens membres | |
| effort, business value | effort, valeur métier | |
| Depends on | Dépend de | |
| details panel | panneau de détail | |
| Releases (tab) | Releases | Not "Planification" for the tab. |
| Task board (tab) | Tableau des tâches | The tab, sidebar entry, breadcrumb, page and planning button. Not "Sprint board" / "Tableau du sprint". |
| Kanban (tab) | Kanban | |
| Reports (tab) | Rapports | Not "Graphiques" for the tab; "un graphique" for one chart is fine. |
| Docs (tab), Documentation | Docs, Documentation | |
| Members, Project settings | Membres, Paramètres du projet | |
| Settings, Profile, Teams | Paramètres, Profil, Équipes | |
| Product Owner, Scrum Master | Product Owner, Scrum Master | |
| Team member, Stakeholder | Membre de l'équipe, Partie prenante | |
| membership | appartenance | The word of the interface (managed memberships, mappings). Not "adhésion". |
| username | identifiant, nom d'utilisateur | Identifiant on user and administration pages, as in the Users list. On API pages, where identifiant means a numeric id, write nom d'utilisateur. A forge account keeps the forge's word. |
| release states: Waiting, In progress, Done | En attente, En cours, Terminé | |
| task states: To do, In progress, Done | À faire, En cours, Terminé | |
| Urgent tasks, Recurrent tasks | Tâches urgentes, Tâches récurrentes | Rows of the sprint board. |
| remaining time | temps restant | Temps restant in the task form, task details and reports; Reste à faire only on board cards and in history. |
| sprint goal, Definition of done | objectif du sprint, Definition of done | |
| burndown, burnup, velocity | burndown, burnup, vélocité | |
| planning poker, retrospective | planning poker, rétrospective | |
| apps | apps (f.) | |
| tags | tags (m.) | |
| access token, personal access token | jeton d'accès, jeton d'accès personnel | |
| email | e-mail | "email" in English prose, "e-mail" in French prose. A UI label keeps its own spelling (**Activation e-mail not received?**). |
| pull request, merge request | pull request, merge request | Use the forge's own term: pull request on GitHub, merge request on GitLab. |
| review (either of them, in general) | revue | The word of the Development tab. Not "pull ou merge request". |
