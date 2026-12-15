---
title: Code (GitHub, GitLab, Gitea, Forgejo, Bitbucket Cloud)
description: Lier des dépôts GitHub, GitLab, Gitea, Forgejo et Bitbucket Cloud à un projet, voir commits, branches et revues sur les stories et les tâches, créer les branches des stories, importer des tickets dans le bac à sable et les garder synchronisés.
---

Liez les dépôts du projet pour voir, sur chaque story et chaque tâche, les commits, les branches et les revues
(pull requests de GitHub, merge requests de GitLab) qui la mentionnent, dans son onglet **Développement**. Kanop fonctionne avec
GitHub et GitLab, sur leur instance publique ou un serveur auto-hébergé, avec votre propre serveur Gitea ou
Forgejo, et avec Bitbucket Cloud. Bitbucket Data Center n'est pas pris en charge.

Tout se trouve sur la page **Code**, sous **Développement** dans la barre latérale du projet. Le Product Owner et le Scrum
Master gèrent les connexions, les dépôts et les réglages ; les autres membres voient les dépôts liés.

## Connecter une forge

Une connexion contient l'adresse d'une forge et les secrets dont Kanop a besoin. **Nouvelle connexion** demande :

- **Forge** : GitHub, GitLab, Gitea, Forgejo ou Bitbucket Cloud.
- **Nom**, affiché dans les listes.
- **URL de base** : vide pour github.com, gitlab.com ou bitbucket.org, sinon l'adresse web de votre serveur, comme
  `https://git.example.org`. Gitea et Forgejo en ont toujours besoin. Un administrateur doit autoriser l'hôte sur
  le serveur Kanop, voir [Forges](/fr/administration/forges/#hôtes-autorisés).
- **Jeton d'API** : facultatif pour les dépôts publics ; nécessaire pour les dépôts privés, pour créer des
  branches et pour commenter.
- **Secret du webhook** : au moins 16 caractères, la même valeur que dans le webhook de la forge.

![Formulaire de nouvelle connexion pour un serveur Forgejo, avec l'URL de base obligatoire](../../../../assets/screenshots/fr/light/scm-connection-form.png)

Le jeton d'API dépend de la forge :

| Forge | Jeton |
| --- | --- |
| GitHub | un fine-grained personal access token sur les dépôts ; Issues: Read pour [importer des tickets](#importer-des-tickets), Read and write pour la [synchronisation des tickets](#synchronisation-des-tickets) |
| GitLab | un jeton d'accès de projet ou de groupe avec le rôle Developer et le scope `api` |
| Gitea, Forgejo | un jeton d'accès d'un utilisateur, de préférence un compte de service, qui a l'écriture sur les dépôts, avec les scopes `write:repository` (branches et statuts de commit), `write:issue` (commentaires, tickets) et `read:user` (comptes des membres) |
| Bitbucket Cloud | un jeton d'accès de dépôt avec Repositories: Write et Pull requests: Read, ou un jeton d'API Atlassian écrit `e-mail:jeton`, avec l'e-mail du compte Atlassian propriétaire du jeton et les scopes `read:repository:bitbucket`, `write:repository:bitbucket`, `read:pullrequest:bitbucket` et, pour les comptes des membres, `read:user:bitbucket`. Bitbucket ne propose plus les mots de passe d'application |

Les deux secrets sont stockés chiffrés et ne sont jamais réaffichés : la connexion indique seulement **Jeton d'API
défini** et **Secret du webhook défini**. Saisissez une nouvelle valeur pour en remplacer un. Le jeton d'API peut être
supprimé, le secret du webhook seulement remplacé.

Changer le schéma, l'hôte, le port ou le chemin de l'URL de base supprime les deux secrets, pour qu'un jeton
donné pour un serveur ne soit jamais envoyé à un autre. Le formulaire vous prévient et demande confirmation avant
d'enregistrer, sauf si vous avez saisi de nouveau les deux secrets, puis reste ouvert pour les recevoir : tant
qu'aucun secret de webhook n'est défini, les webhooks de la forge sont refusés. Renommer une connexion, ou écrire
la même adresse autrement (`https://GitLab.example.org:443/`), les conserve.

## Configurer le webhook

**Configuration du webhook**, sous une connexion, affiche son URL de webhook,
`<KANOP_PUBLIC_URL>/api/v1/scm/webhooks/<id>`, avec un bouton de copie et les étapes propres à la forge :

| | GitHub | GitLab | Gitea, Forgejo | Bitbucket Cloud |
| --- | --- | --- | --- | --- |
| Où | Settings du dépôt, Webhooks, Add webhook | Settings du projet, Webhooks, Add new webhook | Paramètres du dépôt, puis Déclencheurs web, Ajouter un déclencheur web sur Gitea, ou Webhooks, Ajouter un webhook sur Forgejo ; choisissez ensuite Gitea ou Forgejo | Repository settings, Webhooks, Add webhook |
| URL | Payload URL = l'URL du webhook, content type `application/json` | URL = l'URL du webhook | URL cible = l'URL du webhook, méthode HTTP POST, type de contenu POST `application/json` | URL = l'URL du webhook |
| Secret | Secret = le secret de webhook de la connexion | un jeton de signature (collez sa valeur `whsec_...` comme secret de webhook de la connexion), ou un jeton secret | Secret = le secret de webhook de la connexion | Secret = le secret de webhook de la connexion |
| Événements | Pushes, Pull requests, Branch or tag creation or deletion ; pour le statut de la CI, Check suites et Statuses ; pour la [synchronisation des tickets](#synchronisation-des-tickets), Issues | Push events, Tag push events, Merge request events ; pour le statut de la CI, Pipeline events ; pour la synchronisation des tickets, Issues events | Événements personnalisés : sur Gitea, Création, Suppression, Push et Demande d'ajout (modification et synchronisation) ; sur Forgejo, Création, Suppression, Soumission, et parmi les événements de demande d'ajout, Demande d'ajout et Synchronisée ; pour le statut de la CI, Statut du commit sur Gitea, les événements d'exécution du workflow sur Forgejo ; pour la synchronisation des tickets, Tickets | « Choose from a full list of triggers » : Repository Push, Pull request Created, Updated, Merged et Declined ; pour le statut de la CI, Build status created et Build status updated |

Kanop refuse une livraison dont la signature ne correspond pas au secret du webhook. Une forge auto-hébergée peut
bloquer les webhooks vers un réseau local, et une connexion Gitea utilisée avec un serveur Forgejo n'a pas le
statut de CI de Forgejo Actions : voir [Forges](/fr/administration/forges/#webhooks-côté-forge).

Sur Bitbucket Cloud, un push peut modifier plusieurs branches et tags, et Kanop enregistre chacun d'eux.
Bitbucket ne liste que les 5 commits les plus récents de chaque branche d'un push : les commits plus anciens d'un
gros push n'ont pas de lien, mais leur branche et leur pull request en ont un.

## Lier des dépôts

Choisissez une connexion, saisissez le chemin complet du dépôt et cliquez sur **Lier le dépôt** : `propriétaire/nom` sur GitHub, Gitea et
Forgejo, `groupe/sous-groupe/nom` sur GitLab, `espace-de-travail/dépôt` sur Bitbucket Cloud. Kanop vérifie que la
forge le connaît. Seuls les dépôts liés alimentent l'onglet **Développement**. Délier un dépôt, ou supprimer sa
connexion, retire ses liens des stories et des tâches ; rien ne change sur la forge.

## Références

Un message de commit, un nom de branche, ou le titre ou la branche source d'une revue désigne une
story ou une tâche par sa référence. Les réglages **Format des références** fixent sa forme, avec un exemple
pendant la saisie :

| Réglage | Par défaut | Exemple |
| --- | --- | --- |
| **Préfixe** | la clé du projet | `PAY` |
| **Modèle de story** | `{prefix}-{uid}` | `PAY-42` |
| **Modèle de tâche** | `{prefix}-T{uid}` | `PAY-T118` |

`{uid}` est le numéro de la story ou de la tâche. Les références ne tiennent pas compte de la casse, et les
numéros qui ne désignent aucune story ni tâche sont ignorés.

Les **Mots-clés de clôture** sont les mots qui, placés juste avant une référence de tâche, terminent la tâche quand la
[transition automatique](#transitions-automatiques) correspondante est activée : `corrige PAY-T118` ou
`Closes: PAY-T118`. La liste est elle aussi un réglage, de 30 mots au plus ; elle contient au départ fixes, fixed,
closes, closed, resolves, corrige, ferme et résout.

## Onglet Développement

L'onglet **Développement** d'une story ou d'une tâche liste ce que les dépôts liés ont envoyé, du plus récent au
plus ancien et regroupé en **Branches**, **Revues** et **Commits** : le hash court du commit, le numéro de la revue ou
le nom de la branche, son titre, son état (une revue est Ouverte, Fusionnée ou Fermée ; une branche supprimée est
Supprimée), le dépôt, l'auteur et la date, avec un lien vers la forge. L'onglet d'une story montre aussi ce qui
mentionne ses tâches.

Toute personne qui peut ouvrir une pull request ou pousser sur le dépôt peut mentionner une référence : Kanop ne
nomme donc un utilisateur Kanop comme auteur que s'il peut se fier au lien. Sinon il affiche le nom envoyé par la
forge avec un badge **Non vérifié**. Un tel lien peut venir d'un contributeur extérieur : vérifiez-le sur la forge
avant de vous y fier.

| Lien | Vérifié quand |
| --- | --- |
| Commit | GitHub : l'auteur du commit est le compte qui l'a poussé, et l'e-mail ou le compte de forge confirmé de ce compte est celui d'un membre. Gitea, Forgejo, Bitbucket Cloud : l'auteur du commit est le compte qui l'a poussé, et ce compte est le compte de forge confirmé d'un membre ; l'e-mail du commit ne compte jamais, car ces forges rattachent une adresse à un compte sans preuve tant que la confirmation des e-mails est désactivée. GitLab : l'e-mail du commit est celui de la personne qui pousse, et cet e-mail ou son compte de forge confirmé est celui d'un membre |
| Branche | elle a été créée par **Créer les branches**, ou poussée ou créée par un membre (par son e-mail comme ci-dessus sur GitHub et GitLab, ou par son compte de forge confirmé). Une branche poussée d'abord par quelqu'un d'autre devient vérifiée quand un membre pousse dessus |
| Revue | le compte qui l'a ouverte est le compte de forge confirmé d'un membre, ou (GitLab) l'e-mail que GitLab envoie pour ce compte appartient à un membre. GitHub, Gitea, Forgejo et Bitbucket Cloud n'envoient pas d'e-mail fiable : leurs pull requests ne sont vérifiées que par un compte de forge confirmé |

### Comptes des membres

Chaque membre lie son identifiant GitHub, Gitea ou Forgejo, son nom d'utilisateur GitLab ou son identifiant de
compte Atlassian pour Bitbucket Cloud dans son profil, sous
[Comptes de forge](/fr/user-guide/account/#comptes-de-forge). Un compte lié ne vérifie rien tant que le Product
Owner ou le Scrum Master ne l'a pas confirmé : **Comptes des membres**, sous la connexion, liste qui a lié quel
compte, avec **Confirmer** et **Retirer**. Ne confirmez qu'un compte dont vous savez qu'il appartient à ce membre, par
exemple un compte auquel vous avez donné accès au dépôt. Le Product Owner et le Scrum Master détiennent déjà le
secret du webhook, qui peut signer n'importe quel envoi : cette confirmation ne donne à personne un nouveau moyen
de se faire passer pour quelqu'un d'autre.

Seuls le membre, le Product Owner et le Scrum Master voient l'identifiant de forge d'un membre ; les autres
membres voient l'auteur Kanop d'un lien. Un compte est reconnu par son identifiant chez la forge : un identifiant
renommé est donc encore reconnu. Un membre qui quitte le projet, ou dont le compte Kanop est désactivé, n'est plus
reconnu. Un compte de forge ne peut être lié que par un membre par connexion : si quelqu'un d'autre revendique
déjà le vôtre, demandez au Product Owner ou au Scrum Master de retirer cette revendication.

### Statut de la CI

Un commit, et une revue par son dernier commit, affiche le résultat de sa CI à côté de son état :
CI en échec, en cours, en attente, annulée ou réussie, avec un lien vers le résultat. Activez les événements de
CI sur le webhook (voir le tableau plus haut). Quand plusieurs CI rendent compte du même commit, le pire résultat
est affiché, l'échec en premier. Un résultat livré en retard ne remplace jamais un résultat plus récent, et un
nouveau pipeline ou une nouvelle exécution de workflow remplace le résultat d'une plus ancienne. Kanop ne garde
les résultats que pour les commits qu'un lien désigne.

Pour les dépôts Gitea et Forgejo, Kanop lit aussi les statuts de commit sur la forge : une CI qui publie ses
statuts par l'API, comme Woodpecker ou Jenkins, apparaît donc aussi, tout comme les statuts des jobs de Forgejo
Actions. Il suit un commit pendant 24 heures après son lien : un statut arrivé plus tard est manqué. Voir
[Forges](/fr/administration/forges/#statuts-de-ci-de-gitea-et-forgejo).

## Branches et revues

Le réglage **Nom de branche** vaut `feature/{ref}-{slug}` par défaut : `{ref}` est la référence de la story, `{uid}`
son numéro et `{slug}` son nom en minuscules. `{ref}` ou `{uid}` est obligatoire, et les réglages montrent le nom
obtenu pour une story d'exemple.

**Créer les branches**, dans l'onglet **Développement** d'une story ou dans son menu **...**, crée la branche de la story
depuis la branche par défaut de chaque dépôt : les dépôts des tâches de la story, définis par les
[modèles de story](/fr/user-guide/story-templates/), sinon tous les dépôts liés. Le résultat donne chaque branche
comme Créée, Existe déjà ou Échec avec la raison, et les branches apparaissent aussitôt dans l'onglet
**Développement**. Le Product Owner, le Scrum Master et les membres de l'équipe peuvent créer les branches.

Avec **Commenter les pull et merge requests** activé (c'est désactivé par défaut), Kanop ajoute un commentaire à une
revue la première fois qu'elle désigne une story : « Linked to Kanop: », avec le nom de produit de
la [personnalisation](/fr/administration/branding/) s'il y en a un, puis la référence de chaque story, avec un
lien vers la story. Le commentaire ne contient jamais le nom des stories, car toute personne qui peut lire la
revue peut le lire, y compris un inconnu sur un dépôt public. Le lien ne s'ouvre que pour les
personnes connectées à Kanop qui ont accès au projet.

## Transitions automatiques

Les événements de la forge peuvent faire avancer les stories et les tâches à votre place. Les règles font partie
de l'[app d'automatisation des forges](/fr/user-guide/apps/#automatisation-des-forges), que le projet doit
activer ; d'ici là, la section propose **Aller aux apps**, et les liens, le statut de CI et les tags
de release continuent de fonctionner. Chaque règle reste désactivée tant que le Product Owner ou le Scrum Master
ne l'active pas :

| Règle | Ce qui bouge |
| --- | --- |
| Une nouvelle branche démarre sa story | Projets Kanban seulement : une story d'une colonne à faire passe dans la première colonne en cours quand une branche qui la désigne est créée (poussée, créée sur la forge ou par **Créer les branches**) |
| Un mot-clé de clôture termine la tâche | un commit poussé sur la branche par défaut du dépôt avec un mot-clé de clôture juste avant une référence de tâche termine la tâche |
| Une pull ou merge request fusionnée termine ses tâches | les tâches que la demande désigne dans son titre ou sa branche source passent à terminé à la fusion |
| Une pull ou merge request fusionnée termine ses stories | Scrum : une story en cours dont toutes les tâches sont terminées passe à terminé. Kanban : la story passe dans la première colonne terminée |

Seul un lien vérifié fait bouger un élément, et le déplacement se fait au nom de son auteur, avec ses propres
droits : un membre de l'équipe termine ses tâches ou celles sans responsable, une partie prenante ne fait rien
bouger. Un déplacement que le tableau refuse (sprint non démarré, story déjà terminée, limite WIP atteinte,
tâches ouvertes) ou que l'auteur ne pourrait pas faire à la main est ignoré, jamais forcé, et les éléments ne
font qu'avancer. Chaque déplacement apparaît dans l'onglet **Historique** de l'élément avec sa cause, par exemple
« Automatique : revue fusionnée, acme/payments #12 ». Terminer la dernière tâche d'une story Scrum termine la
story, comme quand la tâche est déplacée à la main.

Une story Scrum démarre avec son sprint : un projet Scrum ne propose donc pas la règle des branches. Une valeur
réglée quand le projet était Kanban est gardée et s'applique de nouveau si le projet repasse en Kanban.

## Tags de release

Un tag poussé sur un dépôt lié est rattaché à une release quand son nom suit le modèle **Nom du tag de release**,
`v{version}` par défaut : le tag `v1.2.0` va à la release `1.2.0`. La casse des lettres autour de `{version}` est ignorée ; le
nom de la release doit correspondre exactement. Le modèle se règle sous **Tags de release**, avec des lettres, des
chiffres, `.`, `_`, `/`, `-` et `{version}` une fois. Les membres voient les tags dans le détail de la release,
avec leur dépôt et un lien vers la forge. Un tag ne change rien aux stories et aux tâches : les commits qu'il
contient gardent leurs propres liens.

La même version taguée dans plusieurs dépôts donne un tag par dépôt, et un tag supprimé est délié. Un tag qui ne
désigne encore aucune release est gardé, et apparaît dès qu'une release prend ce nom : taguez `v2.0.0` d'abord,
planifiez la release `2.0.0` ensuite. Renommer une release lie les tags de son nouveau nom ; ceux de son ancien
nom, et ceux d'une release supprimée, sont gardés pour une release qui reprendrait le nom. Kanop garde les 100
plus récents de ces tags en attente par dépôt, et délier le dépôt supprime tous ses tags. Après un changement du
modèle, les tags gardés le suivent à la prochaine création ou au prochain renommage d'une release, ou quand le tag
est poussé de nouveau.

## Importer des tickets

Une équipe qui tient son backlog en tickets GitHub, GitLab, Gitea ou Forgejo peut les importer dans le bac à
sable au lieu de les ressaisir ; Bitbucket Cloud n'est pas pris en charge. Dans l'onglet **Backlog**, le Product Owner
ou le Scrum Master choisit **Importer depuis une forge**, dans le menu **...** à côté de **Nouvelle story**, puis
un dépôt lié. La fenêtre liste ses tickets ouverts, 20 par page ; elle peut montrer les fermés ou tous, et filtrer sur un
label. Cochez les tickets à importer, jusqu'à 100 à la fois d'une page et d'un filtre à l'autre, puis cliquez sur
**Importer**. Kanop lit les tickets avec le jeton de la connexion et n'écrit rien sur la forge.

![La fenêtre Importer depuis une forge : tickets d'un dépôt lié, deux sélectionnés, un déjà importé](../../../../assets/screenshots/fr/light/issue-import.png)

Les pull et merge requests sont écartées de la liste : une page GitHub peut donc contenir moins de tickets, voire
aucun. Gitea et Forgejo ignorent un filtre sur un label que le dépôt n'a pas, comme un label d'organisation, et
envoient tous les tickets : Kanop ne garde alors que ceux qui portent le label, et la page peut aussi être courte.

Chaque ticket devient une story du bac à sable créée par vous, comme si vous l'aviez saisie : mêmes droits,
notifications et hooks de scripts. La story reprend :

| Champ de la story | Depuis le ticket |
| --- | --- |
| Nom | le titre sur une ligne, coupé à 100 caractères avec « … » ; si une autre story du projet porte déjà ce nom, « (#12) » est ajouté (le titre est coupé pour lui laisser la place) |
| Description | le corps, puis une ligne vide et l'adresse du ticket ; le corps est coupé avec « … » pour que l'ensemble tienne en 3000 caractères, l'adresse est toujours gardée |
| Tags | les labels qui correspondent à un tag du catalogue du projet (tag global ou du projet, casse ignorée) ; les autres labels sont écartés |
| Type | Défaut quand un label est `bug` (quelle que soit la casse), sinon Story |

Les textes s'affichent dans Kanop tels qu'ils ont été saisis, sans balisage ; les caractères de contrôle sont
retirés. Une description importée reste un texte venu de l'extérieur de l'équipe : sur un dépôt public, n'importe
qui peut ouvrir un ticket. L'onglet **Développement** de la story montre le ticket d'origine ; son auteur n'apparaît
comme membre que par un [compte de forge](/fr/user-guide/account/#comptes-de-forge) confirmé, sinon comme
l'identifiant de la forge avec un badge **Non vérifié**. Sans la [synchronisation des
tickets](#synchronisation-des-tickets), Kanop ne suit plus le ticket : le fermer sur la forge ne change rien dans
Kanop.

Un ticket est importé une fois par projet. La fenêtre signale les tickets déjà importés avec leur story
(« Importé en PAY-12 »), et un nouvel import les ignore. Supprimer la story permet d'importer de nouveau le
ticket, tout comme délier puis lier de nouveau le dépôt.

Un import a ses limites :

- Un seul import à la fois dans un projet.
- Il s'arrête au bout d'une minute environ ; les tickets qu'il n'a pas atteints sont signalés comme non importés,
  importez-les de nouveau.
- Il s'arrête à la première réponse indiquant que la forge refuse le jeton, est injoignable ou n'est pas autorisée
  sur ce serveur, et signale les tickets restants avec cette raison.
- Une page trop grande pour être lue, à cause de descriptions très longues, est relue avec moins de tickets par
  page ; un ticket de plus de 2 Mo n'est pas importé.

Le message affiché après un import compte les stories créées, les tickets déjà importés et les échecs, avec la
raison de chaque échec. Les membres de l'équipe et les parties prenantes ne peuvent pas importer.

## Synchronisation des tickets

L'[app de synchronisation des tickets](/fr/user-guide/apps/#synchronisation-des-tickets) garde les tickets d'un
dépôt GitHub, GitLab, Gitea ou Forgejo lié en phase avec leurs stories, pour les équipes qui continuent de
travailler dans la forge. Bitbucket Cloud n'est pas pris en charge. L'import des tickets à la main fonctionne sans
l'app.

Quand l'app est active, le Product Owner ou le Scrum Master active **Synchroniser les tickets** dans la ligne du
dépôt. Les autres membres voient un badge **Tickets synchronisés**, qui indique qui a activé la synchronisation et
quand. Le webhook doit envoyer les événements de tickets : Issues sur GitHub, Issues events sur GitLab, Tickets sur
Gitea et Forgejo (voir [Configurer le webhook](#configurer-le-webhook)).

| Sur la forge | Dans Kanop |
| --- | --- |
| Ticket ouvert | une story dans le bac à sable, faite comme par un [import](#importer-des-tickets) ; un ticket déjà importé n'est pas importé de nouveau |
| Titre ou corps modifié | le nom et la description de la story suivent ; quand une autre story du projet porte ce nom, ` (#12)` y est ajouté ; une story terminée garde ses textes |
| Ticket fermé | Scrum : une story en cours dans le sprint en cours est terminée. Kanban : la story va dans la première colonne terminée. Une story dans un autre état ne bouge pas. Un ticket GitHub fermé comme « not planned » ne change rien |
| Ticket rouvert | Scrum : une story terminée repasse en cours. Kanban : la story va dans la première colonne en cours |

Dans l'autre sens, une story qui passe à terminé dans Kanop ferme ses tickets sur la forge, et une story reprise
les rouvre, quelle que soit l'origine du changement : le tableau, un commit de clôture ou l'API. Kanop l'envoie
une fois le changement enregistré, avec le jeton de la connexion, qui doit pouvoir écrire les tickets : Issues:
Read and write sur GitHub, au moins le rôle Reporter sur GitLab, `write:issue` sur Gitea et Forgejo. Un
changement venu du ticket lui-même n'est pas renvoyé. Quand la forge refuse ou ne répond pas, la story garde son
nouvel état, le serveur journalise l'erreur, et le ticket n'est pas modifié plus tard.

Les modifications, fermetures et réouvertures s'appliquent à toutes les stories importées du dépôt, y compris
celles importées avant l'activation. Un ticket jamais importé ne change rien tant qu'il n'est pas rouvert ou
importé. Les tickets confidentiels de GitLab ne sont jamais synchronisés.

Les événements de tickets agissent au nom de l'utilisateur qui a activé la synchronisation, parce que les
personnes qui ouvrent des tickets ne sont souvent pas membres du projet. Les stories sont créées par cet
utilisateur, et les règles du tableau et ses droits s'appliquent ; un changement qui lui serait refusé est ignoré
et journalisé. Les fermetures et réouvertures apparaissent dans l'historique de la story avec une cause comme
« Automatique : ticket fermé, octo-org/backend #42 ». Tant que le compte de cet utilisateur est désactivé, ou que
l'app est désactivée, les événements de tickets sont ignorés. Couper puis réactiver la synchronisation la fait
agir en votre nom ; la couper ne supprime rien.

La synchronisation applique les événements à leur arrivée et ne relit pas le ticket :

- Les événements s'appliquent dans l'ordre où Kanop les reçoit. Une livraison en retard, comme un renvoi ou
  une ancienne modification, peut décaler la story par rapport au ticket : modifiez de nouveau le ticket, ou
  changez la story à la main.
- La forge renvoie les fermetures et réouvertures faites par Kanop. Une story terminée, reprise puis terminée de
  nouveau en quelques secondes peut recevoir la réouverture tardive du premier tour et repasser en cours :
  terminez-la de nouveau.
- Un événement qui échoue dans Kanop est journalisé et n'est pas rejoué. Une fermeture ou une réouverture pas
  encore envoyée quand le serveur s'arrête n'est pas envoyée.
- Un ticket déjà fermé quand son événement d'ouverture est appliqué est importé dans le bac à sable et y reste.
- Quand l'utilisateur au nom duquel agit la synchronisation perd le rôle de Product Owner ou de Scrum Master, elle
  continue avec les droits qui lui restent, et la plupart des changements sont alors ignorés. Coupez puis
  réactivez la synchronisation.

La synchronisation des tickets, les réglages de forge et les règles se pilotent aussi par l'API, voir
[Forges et apps](/fr/api/forges-and-apps/#forges).
