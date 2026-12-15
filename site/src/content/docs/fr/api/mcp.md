---
title: Serveur MCP
description: Connecter un client MCP à Kanop avec un jeton d'accès personnel ou OAuth, et les outils qu'il peut appeler.
---

Kanop sert le Model Context Protocol à l'adresse `/mcp` : un client MCP, comme un assistant de bureau ou un
éditeur de code, peut ainsi lire et modifier vos projets. Le transport est du HTTP streamable sans état, et
chaque requête porte un jeton porteur lié à un utilisateur. Les outils appellent les mêmes services que l'API
REST : un client ne peut donc rien faire par le MCP que l'API REST refuserait à cet utilisateur.

Le serveur MCP est désactivé sur une nouvelle installation. Un administrateur active **Serveur MCP** dans
**Paramètres → Instance → Accès**, et aussi **Jetons d'accès personnels** pour les clients qui se connectent avec
un jeton (voir [Accès](/fr/administration/access/)). Tant que le serveur est désactivé, `/mcp` répond 404
`MCP_SERVER_DISABLED` à tous les clients.

## Se connecter avec un jeton d'accès personnel

1. Connectez-vous, puis ouvrez **Paramètres → Mon compte → Jetons d'accès** depuis le menu utilisateur.
2. Cliquez sur **Nouveau jeton** et choisissez la portée **MCP** (`kanop.mcp`). N'ajoutez **API REST** que si
   le même jeton doit aussi appeler `/api/v1`.
3. Cliquez sur **Créer le jeton**, puis copiez le jeton et la **Configuration du client MCP** affichée en
   dessous.

Cette configuration pointe vers l'adresse de votre Kanop suivie de `/mcp`. La forme exacte du JSON dépend du
client :

```json
{
  "mcpServers": {
    "kanop": {
      "type": "http",
      "url": "https://kanop.example.org/mcp",
      "headers": { "Authorization": "Bearer <token>" }
    }
  }
}
```

Pour vérifier le jeton avant de configurer un client, demandez au serveur la liste de ses outils. La réponse
est un résultat JSON-RPC dont le tableau `tools` liste les outils ; 401 signifie que le jeton est invalide,
expiré ou révoqué, et 403 qu'il n'a pas la portée MCP.

```bash
curl -s -X POST https://kanop.example.org/mcp \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc": "2.0", "id": 1, "method": "tools/list"}'
```

Pour révoquer un jeton, cliquez sur **Révoquer** sur la même page. Changer ou réinitialiser le mot de passe de
l'utilisateur le révoque aussi.

## Se connecter avec OAuth

Un client qui gère OAuth utilise le client public `kanop-mcp`, avec le flux authorization code et PKCE. Un
appel à `/mcp` sans authentification répond 401 avec un en-tête `WWW-Authenticate` qui pointe vers les
métadonnées de la ressource protégée, et les documents de découverte sont servis sous `/.well-known/`.
L'administrateur ajoute l'URL de retour du client à `KANOP_OAUTH_REDIRECT_URIS`.

La première fois, le navigateur ouvre la page de connexion de Kanop, puis la page de consentement. Elle nomme le
client et ce qu'il demande : agir dans Kanop avec vos droits par le serveur MCP (`kanop.mcp`) et, s'il le
demande, lire votre nom et votre nom d'utilisateur (`profile`). **Autoriser** renvoie le navigateur au client
avec un code d'autorisation ; **Annuler** le renvoie avec l'erreur `access_denied`. Les portées déjà accordées
apparaissent à part ; une fois toutes les portées demandées accordées, la page ne s'affiche plus.

![Page de consentement : le client kanop-mcp demande à utiliser le compte, avec ses deux portées, Annuler et Autoriser](../../../../assets/screenshots/fr/light/consent.png)

`/mcp` accepte un jeton porteur avec l'audience MCP et la portée `kanop.mcp` ; les ID tokens sont refusés. Le
client ne reçoit pas de refresh token. Quand son jeton d'accès expire, au bout de 15 minutes, il redemande
l'autorisation, sans rien vous demander tant que votre session Kanop est ouverte dans le navigateur et que le
consentement est donné. Un changement ou une réinitialisation de mot de passe, la désactivation du compte ou un
redémarrage de Kanop coupent son accès immédiatement. Voir
[Jetons](/fr/administration/tokens/#où-fonctionne-chaque-jeton).

## Outils

Le serveur expose {{mcp.tools}} outils.

Les arguments sont des identifiants (`projectId`, `storyId`...). `projectId`, `releaseId`, `sprintId`,
`storyId` et `taskId` acceptent aussi une référence sous forme de chaîne : `"SHOP"`, `"R2"`, `"S7"` (ou
`"current"`, `"next"`, `"last"`), `"SHOP-12"`, `"SHOP-T34"`.

La plupart des outils de mise à jour sont partiels : un champ omis garde sa valeur. `update_project` et
`set_member_roles` font exception et remplacent la valeur entière.

Un appel qui enfreint une règle renvoie un résultat d'erreur avec le même code que l'API REST, par exemple
`FORBIDDEN` quand une partie prenante essaie de créer une tâche. Une erreur de validation nomme chaque champ
invalide et sa limite, par ordre alphabétique, par exemple `VALIDATION_ERROR: estimation: at least 0; name: at
most 100 characters`. Le résultat porte aussi le corps d'erreur REST en contenu structuré :
`{"code": "VALIDATION_ERROR", "message": "...", "fields": {"name": "at most 100 characters"}}`.

| Groupe | Rôle | Outils |
| --- | --- | --- |
| Projets ({{count}}) | Projets, membres et rôles, [invitations](/fr/user-guide/projects-and-roles/#invitations) par e-mail, [préférences](/fr/user-guide/projects-and-roles/#préférences) (lues par les membres, modifiées par le Product Owner et le Scrum Master), archivage et suppression. `create_project` prend un `type` (`SCRUM` ou `KANBAN`) et un `teamId` facultatif ; seuls le propriétaire de l'équipe ou un administrateur changent la visibilité avec `update_project`. `export_project` donne l'[export](/fr/user-guide/projects-and-roles/#exporter) d'un projet entier en zip base64 (Product Owner et Scrum Master). `import_project` lit un tel fichier comme un nouveau projet : un essai à blanc donne l'aperçu et les personnes du fichier, puis un second appel crée le projet avec une clé libre. `create_sample_project` crée le [projet d'exemple](/fr/getting-started/#projet-dexemple) dans la langue de l'utilisateur. | `list_projects`, `get_project`, `create_project`, `update_project`, `list_members`, `set_member_roles`, `remove_member`, `archive_project`, `unarchive_project`, `delete_project`, `get_project_preferences`, `update_project_preferences`, `list_project_invitations`, `create_project_invitation`, `delete_project_invitation`, `export_project`, `import_project`, `create_sample_project` |
| Équipes ({{count}}) | Équipes, leurs Scrum Masters et membres, invitations par e-mail, équipe d'un projet, propriétaire. | `list_teams`, `get_team`, `get_project_team`, `create_team`, `update_team`, `delete_team`, `set_team_member_role`, `remove_team_member`, `leave_team`, `change_project_team`, `change_team_owner`, `list_team_invitations`, `create_team_invitation`, `delete_team_invitation` |
| Portefeuilles ({{count}}) | Portefeuilles regroupant jusqu'à 20 projets, leur clé et leurs projets ; `list_portfolios` liste tous les portefeuilles pour les administrateurs. Membres (les responsables métier agissent comme Product Owner des projets, les parties prenantes les lisent) et invitations par e-mail. | `list_my_portfolios`, `list_portfolios`, `get_portfolio`, `get_portfolio_alignment`, `get_portfolio_progress`, `check_portfolio_key`, `create_portfolio`, `update_portfolio`, `delete_portfolio`, `list_portfolio_members`, `set_portfolio_member`, `remove_portfolio_member`, `list_portfolio_invitations`, `create_portfolio_invitation`, `delete_portfolio_invitation` |
| Utilisateur courant ({{count}}) | Votre compte, vos préférences et votre fil d'activité. `search_users` trouve des identifiants parmi les personnes qui partagent une équipe ou un projet avec vous, et toute autre personne par son nom d'utilisateur exact (tous les utilisateurs pour un administrateur). La photo de profil est un PNG ou un JPEG en base64. Le jeton utilisé : son [niveau d'accès et ses projets](/fr/administration/tokens/#niveau-daccès-et-projets), et sa révocation. | `get_current_user`, `update_profile`, `get_preferences`, `update_preferences`, `set_my_photo`, `delete_my_photo`, `list_my_activities`, `get_my_activity_unread_count`, `mark_my_activities_read`, `search_users`, `get_current_token`, `revoke_current_token` |
| Recherche ({{count}}) | Stories, tâches, features et pages de documentation de tous les projets que vous pouvez lire, trouvées par `KAN-12`, `KAN-T12`, `KAN-F3`, `KAN-D4`, un uid, ou des mots du nom ou de la description (titre ou contenu d'une page). Les résultats sont groupés par type avec un extrait ; `projectKey` et `types` filtrent, `page` lit au-delà des `limit` premiers éléments. Mêmes règles que [`GET /api/v1/search`](/fr/api/rest/#recherche). | `search_items` |
| Administration des utilisateurs ({{count}}) | Comptes utilisateurs, pour les administrateurs. | `get_user`, `list_users`, `create_user`, `update_user`, `set_user_enabled`, `set_user_admin`, `activate_user`, `revoke_user_tokens` |
| Personnalisation ({{count}}) | Nom du produit, couleur de marque, message de connexion, logos et favicon montrés à tous. Ils se règlent dans le [dossier de personnalisation](/fr/administration/branding/), jamais par un outil ; les administrateurs vérifient ce que donne le dossier et pourquoi un élément est ignoré. | `get_branding`, `check_branding_folder` |
| Accès programmatique ({{count}}) | Les interrupteurs d'instance des jetons d'accès personnels (API REST, ligne de commande) et du serveur MCP. Les administrateurs les lisent ou en coupent un ; un interrupteur ne se rallume que dans l'application web ou la configuration. | `get_programmatic_access`, `disable_programmatic_access` |
| Journal d'audit ({{count}}) | Le [journal d'audit](/fr/administration/audit-log/) des connexions, jetons d'accès, changements de compte et appartenances, filtré et paginé. Pour les administrateurs. | `list_audit_events`, `export_audit_events`, `get_audit_settings`, `update_audit_settings` |
| Assistant ({{count}}) | Le fournisseur de modèle de l'assistant intégré, pour les administrateurs : fournisseur, URL de base, modèle, consentement d'un administrateur à envoyer le contenu des projets au fournisseur, projets autorisés, plafond d'usage et compteur. Le test de connexion classe son résultat (authentification refusée, modèle ou chemin introuvable, redirection, injoignable...). Seul `apiKeyStored` indique si une clé d'API est enregistrée. | `get_assistant_settings`, `update_assistant_settings`, `test_assistant_connection` |
| Apps ({{count}}) | Les [apps](/fr/user-guide/apps/) d'un projet et l'état activé ou non de chacune ; le Product Owner ou le Scrum Master les active ou les désactive. Désactiver une app garde ses réglages. | `list_apps`, `enable_app`, `disable_app` |
| Rétrospective ({{count}}) | Tableaux de l'[app rétrospective](/fr/user-guide/apps/#tableau-de-rétrospective), un par sprint. Le Product Owner ou le Scrum Master ouvre et ferme un tableau ; la fermeture ajoute un résumé à la rétrospective du sprint. Les membres autres que les parties prenantes ajoutent des cartes anonymes et ont trois votes chacun. Une carte peut devenir une tâche du sprint suivant ou une story du bac à sable. Aucun outil ne dit qui a écrit une carte ou qui a voté. | `list_retrospectives`, `get_retrospective`, `open_retrospective`, `close_retrospective`, `add_retrospective_card`, `update_retrospective_card`, `delete_retrospective_card`, `vote_retrospective_card`, `unvote_retrospective_card`, `create_retrospective_action` |
| Planning poker ({{count}}) | Les votes de l'[app planning poker](/fr/user-guide/apps/#planning-poker). Le Product Owner ou le Scrum Master ouvre un vote sur une story, le révèle, lance un autre tour, le ferme ou fixe l'estimation retenue ; le Scrum Master et les membres de l'équipe jouent une carte. Les cartes restent cachées jusqu'à la révélation, sauf la vôtre (`myCard`). Projets Scrum seulement, et chaque écriture demande l'app active. | `list_poker_votes`, `get_poker_vote`, `open_poker_vote`, `play_poker_vote_card`, `reveal_poker_vote`, `start_poker_vote_round`, `estimate_poker_vote`, `close_poker_vote` |
| Backlog ({{count}}) | Features, stories et tests d'acceptation : créer, classer, accepter, estimer, terminer. | `list_features`, `create_feature`, `update_feature`, `delete_feature`, `get_feature`, `rank_feature`, `mark_feature_done`, `reopen_feature`, `list_stories`, `get_story`, `create_story`, `update_story`, `delete_story`, `accept_story`, `return_story_to_sandbox`, `estimate_story`, `rank_story`, `list_acceptance_tests`, `get_acceptance_test`, `create_acceptance_test`, `update_acceptance_test_state`, `update_acceptance_test`, `rank_acceptance_test`, `delete_acceptance_test` |
| Conversions de stories ({{count}}) | Copier ou découper une story, la transformer en feature ou en tâche urgente. | `copy_story`, `split_story`, `turn_story_into_feature`, `turn_story_into_task` |
| Modèles de story ({{count}}) | Modèles qui portent des valeurs par défaut de story et une liste de tâches ; `apply_story_template` crée les tâches sur une story. `create_story` prend un `templateId`, et les modèles comme les stories prennent une `color` facultative. | `list_story_templates`, `get_story_template`, `create_story_template`, `update_story_template`, `delete_story_template`, `apply_story_template` |
| Notes de release ({{count}}) | Modèles des notes de release et de sprint, en Markdown ou en HTML : un en-tête, des sections qui retiennent les stories terminées par type et par tags, un pied. Tous les membres les lisent, le Product Owner et le Scrum Master les gèrent. Les outils de génération écrivent les notes d'un sprint ou d'une release entière à partir d'un modèle, en remplissant les variables comme `{story.ref}` et `{story.name}`, échappées selon le format. | `list_notes_templates`, `get_notes_template`, `create_notes_template`, `update_notes_template`, `delete_notes_template`, `generate_sprint_notes`, `generate_release_notes` |
| Filtres enregistrés ({{count}}) | Filtres du backlog enregistrés sous un nom, privés à leur propriétaire ou partagés avec le projet par un Product Owner ou un Scrum Master. Le propriétaire les modifie et les supprime ; un Product Owner ou un Scrum Master aussi, pour un filtre partagé. | `list_saved_filters`, `get_saved_filter`, `create_saved_filter`, `update_saved_filter`, `delete_saved_filter` |
| Acteurs ({{count}}) | Les personnes pour qui les stories sont écrites. Tous les membres les lisent ; le Product Owner et le Scrum Master les créent, les renomment et les suppriment ; deux acteurs ne peuvent pas porter le même nom, sans tenir compte de la casse. `create_story` et `update_story` prennent `actorIds`, `list_stories` et les outils de filtres enregistrés prennent `actorId`. | `list_actors`, `get_actor`, `create_actor`, `update_actor`, `delete_actor` |
| Planification ({{count}}) | Releases et sprints, planification des stories dans les sprints, clôture. | `list_releases`, `create_release`, `get_release`, `update_release`, `delete_release`, `activate_release`, `close_release`, `reopen_release`, `list_sprints`, `create_sprint`, `get_sprint`, `generate_sprints`, `update_sprint`, `delete_sprint`, `activate_sprint`, `close_sprint`, `reopen_sprint`, `plan_story`, `unplan_story`, `autoplan_sprint`, `unplan_sprint_stories`, `autoplan_release`, `unplan_release_stories`, `shift_story_to_next_sprint`, `mark_story_done`, `mark_story_undone` |
| Tâches ({{count}}) | Tâches de story et tâches de sprint (urgentes et récurrentes) : état, temps restant, responsable, blocage. `copy_task` ajoute une copie à faire dans la même story ou la même ligne. `turn_task_into_story` remplace une tâche par une story du bac à sable qui garde ses commentaires et ses fichiers. `move_task` déplace une tâche sous une autre story ouverte du projet, dans n'importe quel sprint ou hors sprint. `list_my_tasks` liste vos tâches ouvertes dans tous les projets, `get_my_daily_tasks` vos tâches du sprint en cours, pour le daily. | `list_sprint_tasks`, `list_story_tasks`, `get_task`, `create_task`, `copy_recurrent_tasks`, `copy_task`, `turn_task_into_story`, `move_task`, `list_my_tasks`, `get_my_daily_tasks`, `update_task`, `update_task_state`, `update_task_estimation`, `rank_task`, `set_task_blocked`, `take_task`, `release_task`, `delete_task` |
| Tableaux ({{count}}) | Colonnes du tableau des tâches et du tableau Kanban, et stories sur le tableau Kanban. | `list_board_columns`, `create_board_column`, `update_board_column`, `move_board_column`, `delete_board_column`, `list_kanban_stories`, `move_kanban_story` |
| Tags ({{count}}) | Le catalogue de tags : tags globaux (administrateurs) et tags de projet (Product Owner, Scrum Master), chacun avec une couleur d'une palette fixe. Les outils de création et de mise à jour des stories, tâches et features prennent une liste `tags` de noms du catalogue, et `list_stories` filtre par `tag`. | `list_tags`, `create_tag`, `update_tag`, `delete_tag`, `get_tag_usage` |
| Rapports ({{count}}) | Burndown et burnup du sprint, burnup et vélocité de la release, parking lot du projet ou d'une release, vélocité des sprints clos, flux cumulé du projet ou d'une release, débit et temps de cycle Kanban. | `get_sprint_report`, `get_release_report`, `get_parking_lot`, `get_project_velocity`, `get_cumulative_flow`, `get_kanban_metrics` |
| Commentaires et historique ({{count}}) | Commentaires des stories, tâches, features et pages de documentation, et historique des stories, tâches et features. | `list_comments`, `add_comment`, `update_comment`, `delete_comment`, `list_history` |
| Pièces jointes ({{count}}) | Fichiers de tout type joints aux stories, tâches, features, releases et sprints, échangés en base64. Les lecteurs du projet les listent et les lisent ; le Product Owner, le Scrum Master et les membres de l'équipe en ajoutent et en suppriment, sauf dans un projet archivé. | `list_attachments`, `get_attachment`, `add_attachment`, `delete_attachment` |
| Documentation ({{count}}) | L'arbre de pages Markdown d'un projet ou d'un espace de documentation, chaque page désignée par `KAN-D4`. Voir [Outils de documentation](#outils-de-documentation). | `list_doc_pages`, `get_doc_page`, `get_doc_page_outline`, `get_doc_page_section`, `create_doc_page`, `update_doc_page`, `replace_doc_page_fragment`, `add_doc_page_section`, `move_doc_page`, `delete_doc_page` |
| Historique de la documentation ({{count}}) | Versions d'une page : chaque enregistrement qui change son titre ou son contenu crée une version numérotée. | `list_doc_page_versions`, `get_doc_page_version`, `compare_doc_page_versions`, `restore_doc_page_version` |
| Pièces jointes de documentation ({{count}}) | Images PNG et JPEG et diagrammes draw.io (`.drawio.svg`) joints à une page et affichés dans son contenu par `![libellé](attachment:<id>)`, échangés en base64. | `list_doc_attachments`, `get_doc_attachment`, `add_doc_attachment`, `replace_doc_attachment`, `delete_doc_attachment` |
| Références de la documentation ({{count}}) | Les références d'éléments écrites dans les pages, et les pages qui citent un élément. | `resolve_doc_references`, `list_item_doc_pages` |
| Espaces de documentation ({{count}}) | Des espaces de pages qui n'appartiennent à aucun projet, avec leurs propres membres. | `list_doc_spaces`, `get_doc_space`, `create_doc_space`, `update_doc_space`, `delete_doc_space`, `list_doc_space_members`, `set_doc_space_member`, `remove_doc_space_member` |
| Pages liées au code ({{count}}) | Une page liée à un dépôt du projet et à 20 chemins au plus, signalée à relire quand une modification de ces chemins est fusionnée. | `get_doc_page_code_link`, `set_doc_page_code_link`, `delete_doc_page_code_link`, `mark_doc_page_reviewed`, `list_doc_page_reviews` |
| Abonnés ({{count}}) | Suivre une story par e-mail. | `list_story_followers`, `follow_story`, `unfollow_story` |
| Forges ({{count}}) | Connexions GitHub, GitLab, Gitea, Forgejo et Bitbucket Cloud, dépôts liés, réglages des références et des branches, liens de développement avec l'état de leur CI, branches de story, tags Git liés aux releases. Les comptes de forge des membres sont liés par le membre et confirmés par le Product Owner ou le Scrum Master. Le Product Owner ou le Scrum Master liste les tickets d'une forge et les [importe dans le bac à sable](/fr/user-guide/repositories/#importer-des-tickets), et active ou coupe la [synchronisation des tickets](/fr/user-guide/repositories/#synchronisation-des-tickets) d'un dépôt (app de synchronisation des tickets). Les règles de transition automatiques font partie de l'[app d'automatisation des forges](/fr/user-guide/apps/#automatisation-des-forges) : tant qu'elle est coupée, `update_scm_rules` refuse d'activer une règle, mais lire les règles et les désactiver fonctionne toujours. | `list_repositories`, `link_repository`, `unlink_repository`, `list_scm_connections`, `get_scm_connection`, `update_scm_connection`, `delete_scm_connection`, `list_dev_links`, `get_scm_settings`, `update_scm_settings`, `get_scm_rules`, `update_scm_rules`, `list_git_tags`, `create_story_branches`, `list_my_forge_accounts`, `link_forge_account`, `unlink_forge_account`, `list_forge_accounts`, `confirm_forge_account`, `remove_forge_account`, `list_forge_issues`, `import_forge_issues`, `start_issue_sync`, `stop_issue_sync` |
| Scripts ({{count}}) | État, exécutions et travaux des [extensions de scripts](/fr/integrations/scripting/), pour les administrateurs. | `get_scripting_status`, `reload_scripting`, `list_script_runs`, `list_script_jobs`, `retry_script_job`, `run_script_schedule`, `preview_script_mapping`, `run_script_mapping` |

Les outils d'administration des utilisateurs et des scripts, les outils d'accès programmatique, ceux du
journal d'audit, `unarchive_project` et `change_team_owner` répondent `FORBIDDEN` à quiconque n'est
pas administrateur.

### Limites et erreurs

- `export_project` et `import_project` traitent jusqu'à 32 Mio de fichiers ; un export plus gros échoue avec
  `EXPORT_TOO_LARGE`.
- Une photo de profil passe les contrôles de l'application web : `UNSUPPORTED_PHOTO_TYPE`, `INVALID_PHOTO`, et
  `PHOTO_TOO_LARGE` au-delà de 2 Mio.
- Une pièce jointe échoue avec `ATTACHMENT_EMPTY` quand le fichier est vide, `ATTACHMENT_TOO_LARGE` au-delà de
  4 Mio, et `ATTACHMENT_QUOTA_EXCEEDED` au-delà de 200 fichiers par élément ou de 500 Mio par projet, un quota
  partagé avec les pièces jointes de la documentation.
- Un nom d'acteur déjà pris, sans tenir compte de la casse, échoue avec `ACTOR_NAME_TAKEN`.
- Les outils d'une app répondent `APP_DISABLED` tant que l'app est désactivée : tous
  les outils de rétrospective, et `update_scm_rules` quand il active une règle. Voir
  [Forges et apps](/fr/api/forges-and-apps/) pour les autres erreurs des apps.

### Outils de documentation

Tous ceux qui lisent un projet lisent ses pages. Le Product Owner, le Scrum Master et les membres de l'équipe
les écrivent, sauf dans un projet archivé. Dans un espace de documentation, ses membres lisent les pages, ses
rédacteurs et ses gestionnaires les écrivent. Les outils de pages, d'historique, de pièces jointes et de
références prennent `spaceId` au lieu de `projectId` pour les pages d'un espace.

`update_doc_page` prend la `baseVersion` lue avec `get_doc_page` et échoue avec `DOC_PAGE_CONFLICT` si la page
a été enregistrée depuis. Pour modifier une partie d'une longue page, `get_doc_page_outline` liste ses sections
et `get_doc_page_section` en lit une par son ancre ou son titre (`intro` pour le texte avant le premier titre).
`replace_doc_page_fragment` remplace une partie du contenu, une section ou un diagramme par exemple, et
s'applique encore après un autre enregistrement tant que cette partie n'a pas changé.
`add_doc_page_section` ajoute une section après une autre ou à la fin, avec la même règle. Sinon, les deux
échouent avec `DOC_PAGE_CONFLICT`. Déplacer une page sous une de ses descendantes échoue avec `DOC_PAGE_CYCLE`.

Les lecteurs listent, lisent et comparent les versions d'une page. `compare_doc_page_versions` donne un diff
unifié où les longues suites inchangées sont repliées, coupé après 5 000 lignes par une ligne
`@@ N more lines not shown @@`. Les rédacteurs restaurent une ancienne version avec
`restore_doc_page_version`, qui l'enregistre comme nouvelle version : l'historique reste complet. Il prend la
`baseVersion` actuelle et échoue avec `DOC_PAGE_CONFLICT` si la page a été enregistrée depuis ; une version
inconnue donne `DOC_PAGE_NOT_FOUND`.

Les pièces jointes suivent les droits des pages. Leur type est lu dans les octets :

| Code | Cause |
| --- | --- |
| `DOC_ATTACHMENT_TYPE` | un autre type, ou un `kind` qui ne correspond pas |
| `DOC_ATTACHMENT_INVALID` | un fichier abîmé ou trop coûteux à traiter |
| `DOC_ATTACHMENT_TOO_LARGE` | plus de 4 Mio |
| `DOC_QUOTA_EXCEEDED` | plus de 200 fichiers par page, ou de 500 Mio par projet ou par espace |
| `DOC_DRAWIO_DISABLED` | un diagramme alors que draw.io est désactivé |

Les références s'écrivent `KAN-12` (story), `KAN-T12` (tâche), `KAN-F3` (feature) ou `KAN-D4` (page),
éventuellement d'un autre projet, ou `ARCH-D1` pour une page d'un espace de documentation ; celles qui sont dans
un bloc de code ou du code en ligne ne comptent pas. `resolve_doc_references` ne renvoie que les éléments que
vous pouvez lire : les éléments inconnus et ceux des projets ou espaces que vous ne pouvez pas lire sont omis,
si bien qu'une page d'espace n'apparaît comme lien que pour les lecteurs de l'espace. `list_item_doc_pages`
liste les pages qui citent une story, une tâche ou une feature parmi les pages que vous pouvez lire, pages
d'espaces comprises (`spaceId`, `spaceKey`). `get_doc_page` renvoie aussi les références résolues de la page.

Un espace de documentation se désigne par sa clé comme un projet (`ARCH-D1`). Un lecteur lit et commente les
pages, un rédacteur les écrit aussi, et un gestionnaire renomme ou supprime en plus l'espace et choisit ses
membres. Les administrateurs créent les espaces et les atteignent tous. Un non-membre reçoit
`DOC_SPACE_NOT_FOUND`, et le dernier gestionnaire ne peut être ni retiré ni rétrogradé
(`DOC_SPACE_LAST_MANAGER`). Les commentaires d'une page d'espace passent par les outils de commentaires avec
`spaceId` et le `targetType` `DOC_PAGE`.

Une page liée au code est signalée à relire quand une pull request (GitHub, Gitea, Forgejo) ou une merge
request (GitLab) qui modifie un de ses chemins est fusionnée dans la branche par défaut. Elle reste à relire,
avec un lien vers la demande, jusqu'à ce que quelqu'un la marque comme relue. Les lecteurs du projet lisent
les liens ; le Product Owner, le Scrum Master et l'équipe les posent, les retirent et marquent les pages comme
relues. Poser un lien demande l'app doc-code-links (`APP_DISABLED`), et un dépôt
Bitbucket donne `SCM_CHANGED_FILES_UNSUPPORTED`.

### Outils destructifs

{{mcp.destructive}} outils portent `destructiveHint: true` dans `tools/list`, et leur description commence par
« Destructive » : un client peut ainsi demander confirmation avant de les appeler.

| Outil {{destructive}} | Ce qui est perdu |
| --- | --- |
| `delete_project` | le projet avec ses releases, sprints, features, stories, tâches et son historique |
| `remove_member` | tous les rôles de l'utilisateur dans le projet, rôle d'équipe compris : il quitte donc aussi les autres projets de l'équipe |
| `delete_team`, `remove_team_member`, `leave_team` | l'équipe, ou une appartenance à tous les projets de l'équipe |
| `delete_portfolio` | le portefeuille ; ses projets restent |
| `remove_portfolio_member` | le rôle du membre dans le portefeuille et les droits qu'il donnait sur ses projets |
| `delete_project_invitation`, `delete_team_invitation`, `delete_portfolio_invitation` | une invitation en attente : son lien ne fonctionne plus |
| `delete_feature`, `delete_story`, `delete_acceptance_test`, `delete_task`, `delete_comment` | l'élément (une story avec ses tâches et ses tests d'acceptation) |
| `turn_task_into_story` | la tâche, remplacée par une story du bac à sable qui garde ses commentaires et ses fichiers |
| `delete_attachment` | le fichier joint d'une story, d'une tâche, d'une feature, d'une release ou d'un sprint |
| `turn_story_into_feature`, `turn_story_into_task` | la story, remplacée par une feature ou une tâche urgente |
| `delete_release`, `delete_sprint` | une release ou un sprint en attente ; ses stories retournent au backlog |
| `delete_board_column` | la colonne ; ses éléments vont dans la première colonne de même catégorie |
| `delete_story_template` | le modèle ; les stories créées à partir de lui gardent leurs tâches |
| `delete_notes_template` | le modèle de notes ; les notes déjà générées ne bougent pas |
| `delete_saved_filter` | le filtre enregistré ; les stories qu'il retenait ne changent pas |
| `delete_actor` | l'acteur ; ses stories restent et perdent le lien vers lui |
| `delete_tag` | le tag, retiré de toutes les stories, tâches et features qui le portent (`get_tag_usage` donne leur nombre) |
| `delete_retrospective_card` | la carte d'un tableau de rétrospective et ses votes |
| `delete_doc_page` | la page et toutes ses sous-pages, avec leurs versions et leurs pièces jointes |
| `delete_doc_attachment` | le fichier joint ; les pages qui l'affichent montrent une image manquante |
| `delete_doc_page_code_link` | le lien de la page vers le code et ses relectures en attente ; la page reste |
| `delete_doc_space` | l'espace de documentation avec toutes ses pages, leurs versions, pièces jointes et commentaires, et ses membres |
| `remove_doc_space_member` | l'accès de l'utilisateur à l'espace de documentation et à ses pages |
| `unlink_repository`, `delete_scm_connection` | le dépôt ou la connexion et ses commits, branches et revues enregistrés dans Kanop ; rien n'est supprimé sur la forge |
| `update_scm_connection` (quand l'URL de base change) | l'identifiant d'API et le secret de webhook de la connexion, à saisir de nouveau dans Kanop ; les webhooks sont refusés d'ici là |
| `unlink_forge_account`, `remove_forge_account` | le compte de forge d'un membre sur une connexion ; les liens déjà attribués gardent leur auteur |
| `set_user_enabled` (à la désactivation) | les jetons d'accès personnels et les autorisations OAuth de l'utilisateur, définitivement |
| `set_user_admin` (au retrait) | le droit d'administrateur de l'utilisateur et ses sessions de navigateur ; le dernier administrateur actif garde le droit |
| `revoke_user_tokens` | les jetons d'accès personnels de l'utilisateur, définitivement |
| `delete_my_photo` | votre photo de profil ; vos initiales s'affichent à la place |
| `revoke_current_token` | le jeton qui porte l'appel (jeton d'accès personnel ou OAuth), définitivement ; les autres jetons restent valides |
| `run_script_schedule`, `run_script_mapping` | ce que le script ou le mapping modifie |
| `update_audit_settings` | les événements d'audit plus anciens que la nouvelle durée de conservation, à la purge horaire suivante |
| `disable_programmatic_access` | l'accès à l'API et à la ligne de commande par jetons personnels, ou tout le serveur MCP (cette connexion comprise), jusqu'à ce qu'un administrateur le rallume dans l'application web |
| `update_assistant_settings` (quand le fournisseur, le schéma, l'hôte ou le port change) | la clé d'API enregistrée pour un nouveau fournisseur ou un nouvel hôte, le consentement pour un nouveau schéma, hôte ou port, à redonner |

### Type de projet

Tous les outils restent dans `tools/list`, quel que soit le type du projet. Un outil qui ne s'applique pas au
type du projet répond `PROJECT_TYPE_MISMATCH` et ne change rien.

| Disponible dans | Outils |
| --- | --- |
| Projets Scrum seulement | les outils du groupe Planification, `open_retrospective`, `get_sprint_report`, `get_release_report`, `list_sprint_tasks`, `copy_recurrent_tasks`, `get_my_daily_tasks` ; `create_task` avec un `sprintId` ; `update_task_state` avec un `columnId`, un `storyId` ou un `targetType`. `turn_story_into_task` demande un sprint en cours. |
| Projets Kanban seulement | `list_kanban_stories`, `move_kanban_story`, `get_kanban_metrics` |
| Les deux | tous les autres outils. Dans un projet Kanban, les tâches appartiennent à leur story, et `update_task_state` les fait passer entre À faire, En cours et Terminé sans sprint. Les outils de colonnes modifient les deux tableaux dans les deux types. |

### Aucun secret par le MCP

Aucun outil ne prend ni ne renvoie de mot de passe, d'identifiant de forge, de secret de webhook ou de jeton
d'accès personnel : aucun ne se retrouve donc dans une conversation. `get_current_user` dit seulement si un mot
de passe est défini, et `list_scm_connections` seulement si les secrets d'une connexion sont renseignés. Ces
opérations n'ont pas d'outil ; faites-les dans l'interface web ou par l'[API REST](/fr/api/rest/) :

- changer un mot de passe, le vôtre ou celui d'un autre utilisateur ;
- changer l'adresse e-mail de votre compte : `update_profile` ne change que les noms et répond `FORBIDDEN` à
  une autre adresse, car le changement demande le mot de passe actuel dans le navigateur ;
- créer une connexion de forge, et saisir ou remplacer son jeton d'API et son secret de webhook.
  `update_scm_connection` ne change que le nom et l'URL de base. Une nouvelle URL de base efface les deux
  secrets et met `secretsCleared` à vrai, d'où le marquage destructif de l'outil ;
- saisir ou remplacer la clé d'API du fournisseur de modèle de l'assistant, et consentir à envoyer le contenu
  des projets à ce fournisseur. `update_assistant_settings` n'a ni paramètre de clé ni paramètre de
  consentement, et refuse d'activer l'assistant sans consentement ; `get_assistant_settings` dit seulement si
  une clé est enregistrée ;
- créer et révoquer des jetons d'accès personnels. `revoke_user_tokens` permet à un administrateur de révoquer
  tous les jetons d'un utilisateur et ne renvoie rien ; `revoke_current_token` ne révoque que le jeton de
  l'appel, et c'est ainsi que `kanop logout` met fin à son jeton.

### Non disponible par le MCP

Quelques endpoints REST n'ont pas d'outil, volontairement, en plus des secrets ci-dessus :

- lister vos jetons d'accès personnels et vos identités d'authentification unique, et lier ou délier une
  identité : cela ne fonctionne que dans une session de navigateur, et lier une identité passe par une
  redirection vers le fournisseur d'identité ;
- l'écran de consentement OAuth et les parcours de connexion (inscription, vérification de l'e-mail,
  réinitialisation du mot de passe) : ils se déroulent dans le navigateur avant que le client ait un jeton, et
  un client ne peut pas s'accorder lui-même l'accès ;
- les webhooks des forges, le provisionnement SCIM et les endpoints de scripts sous `/api/v1/ext/` : les
  forges, les fournisseurs d'identité et les systèmes externes les appellent avec leurs propres identifiants ;
- le flux d'événements en direct (`/api/v1/events`), qui pousse les changements vers les pages ouvertes dans
  le navigateur ; un client lit l'état courant avec les outils ;
- les conversations de l'assistant intégré, qui est lui-même une interface vers un modèle de langage
  travaillant avec ces outils ; les administrateurs le configurent avec les outils de l'assistant ;
- rallumer les jetons personnels ou le serveur MCP : le serveur MCP ne peut pas répondre tant qu'il est coupé,
  un interrupteur ne se rallume donc que dans l'application web ou la configuration ;
- les photos des autres utilisateurs et les images de la personnalisation, que le navigateur affiche ; les
  outils renvoient leurs URL (`photoUrl`, `get_branding`, `check_branding_folder`).

Le [client en ligne de commande](/fr/api/cli/) expose les mêmes outils sous forme de commandes `kanop`.
