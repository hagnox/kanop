---
title: Apps
description: Activer et désactiver les apps d'un projet, ce que fait chaque app, et ce que la désactivation garde.
---

Les apps ajoutent des fonctionnalités à un projet : automatisation des forges, synchronisation des tickets, tableau
de rétrospective, planning poker, diagrammes draw.io et pages liées au code. Chaque projet choisit ses apps : une
app n'agit qu'une fois activée dans le projet. Sans l'app, le reste du produit continue de fonctionner.

## Activer ou désactiver une app

Ouvrez **Apps**, sous **Développement** dans la barre latérale du projet. Chaque app montre son nom, ce qu'elle fait, un lien vers sa documentation et
son état :

| État | Signification |
| --- | --- |
| Active | le projet a activé l'app : l'app agit |
| Désactivée | personne n'a activé l'app dans ce projet |

![La section Apps des paramètres du projet, avec l'app d'automatisation des forges active](../../../../assets/screenshots/fr/light/apps.png)

Le Product Owner et le Scrum Master changent l'état d'une app avec **Activer** et **Désactiver**. Les autres membres
voient seulement la liste, et un projet archivé ne peut pas changer ses apps. Un changement apparaît tout de
suite dans les autres pages ouvertes du projet.

Désactiver une app ne supprime rien. L'app cesse d'agir et ses écrans sont masqués, mais ses réglages et ses
données restent dans le projet : la réactiver remet tout comme avant.

## Automatisation des forges

L'app d'automatisation des forges applique les
[transitions automatiques](/fr/user-guide/repositories/#transitions-automatiques) : une nouvelle branche démarre
sa story dans un projet Kanban, et une revue fusionnée ou un mot-clé de clôture dans un commit
termine des tâches et des stories.

Sans l'app, les forges fonctionnent toujours : commits, branches, revues, statut de CI et tags de release sont
enregistrés et affichés sur les stories, les tâches et les releases. Seuls les changements d'état manquent. Tant
que l'app est désactivée, la page **Code** masque les règles de transitions automatiques et propose
**Aller aux apps** ; les règles enregistrées sont gardées. Une règle peut toujours être désactivée, mais il faut l'app pour en
activer une.

## Synchronisation des tickets

L'app de synchronisation des tickets garde les tickets des dépôts
GitHub, GitLab, Gitea et Forgejo liés en phase avec leurs stories, dans les deux sens : un ticket ouvert devient
une story du bac à sable, un ticket fermé termine sa story, et une story terminée dans Kanop ferme son ticket. La
synchronisation s'active par dépôt, voir
[Synchronisation des tickets](/fr/user-guide/repositories/#synchronisation-des-tickets).

Sans l'app, les tickets s'[importent](/fr/user-guide/repositories/#importer-des-tickets) toujours à la main.
Tant qu'elle est désactivée, les interrupteurs **Synchroniser les tickets** sont masqués et les événements de tickets
ignorés. Chaque dépôt garde son réglage et se synchronise de nouveau quand l'app revient.

## Tableau de rétrospective

L'app rétrospective donne à chaque sprint un tableau pour sa
rétrospective. Elle n'existe que dans les projets Scrum, puisqu'un projet Kanban n'a pas de sprint. Ouvrez le
sprint dans l'onglet **Releases** et cliquez sur **Tableau de rétrospective** dans son détail ; le bouton n'apparaît qu'aux
membres du projet, tant que l'app est active.

![Un tableau de rétrospective à trois colonnes, avec des cartes et des votes](../../../../assets/screenshots/fr/light/retrospective.png)

- Le Product Owner ou le Scrum Master ouvre le tableau d'un sprint en cours ou terminé avec **Ouvrir le tableau**
  et choisit ses **Colonnes** : À garder / À améliorer / Idées (par défaut) ou Commencer / Arrêter / Continuer.
- Les membres ajoutent des cartes et votent ; les parties prenantes lisent seulement le tableau.
- Chaque membre a trois votes par tableau, au plus un par carte, et peut retirer un vote. Le tableau montre
  combien de votes a une carte, jamais qui a voté.
- Un tableau contient au plus 200 cartes, et chaque membre en écrit au plus 30.
- Les cartes et les votes apparaissent aussitôt chez toutes les personnes qui ont le tableau ouvert.

Les cartes sont anonymes. Personne, administrateurs compris, ne voit qui a écrit une carte : ni à l'écran, ni
dans l'API, les outils MCP, les mises à jour en direct ou les journaux. Vos cartes portent un badge **La vôtre**, et
vous les modifiez ou les supprimez tant que le tableau est ouvert. Le Product Owner et le Scrum Master peuvent
supprimer n'importe quelle carte.

Le Product Owner ou le Scrum Master ferme le tableau avec **Fermer le tableau**. Un tableau fermé ne prend plus de
carte ni de vote et reste lisible. La fermeture ajoute un résumé sous le texte de rétrospective du sprint : les
trois cartes les plus votées de chaque colonne, puis les actions, dans la langue de la personne qui ferme. Le
texte déjà présent est gardé et reste modifiable. Si le champ devait dépasser 10 000 caractères, ce sont les
lignes des cartes qui sont raccourcies, jamais le texte existant ni les actions.

Le texte de rétrospective du sprint, dans son onglet **Notes**, reste modifiable sans l'app. Tant que
l'app est désactivée, les tableaux sont gardés et masqués, et la page du tableau renvoie vers **Paramètres du
projet → Apps**.

### Transformer une carte en action

Tant que le tableau est ouvert, le Product Owner ou le Scrum Master transforme une carte en action avec **En faire
une action** :

- **Tâche urgente du sprint suivant**, ou **Tâche récurrente du sprint suivant** : une tâche du sprint qui suit celui du
  tableau. Ce sprint doit exister et ne pas être terminé : créez-le d'abord si besoin.
- **Story dans le bac à sable** : une story suggérée, comme celles créées depuis le backlog.

La tâche ou la story prend le début de la carte comme nom et la carte entière comme description. Elle est créée
au nom de la personne qui a fait l'action, jamais de l'auteur de la carte, et la carte affiche alors sa clé. Une
carte ne donne qu'une action, et ne peut plus être supprimée une fois qu'elle en a une. Supprimer ensuite la
tâche ou la story laisse la carte sans action.

### Ce que couvre l'anonymat

Kanop ne dit jamais qui a écrit une carte ni qui a voté. Certaines choses restent visibles ou se devinent :

- Le Product Owner et le Scrum Master peuvent supprimer toutes les cartes : leurs boutons de suppression ne
  désignent donc personne.
- Dans une très petite équipe, les cartes et les votes se devinent d'après les présents, et les cartes restent
  dans l'ordre où elles ont été écrites.
- L'auteur d'une carte est enregistré, pour qu'il puisse la modifier. Un administrateur qui a accès à la base de
  données peut le lire.
- Supprimer un compte retire ses votes, y compris sur les tableaux fermés.

## Planning poker

L'app planning poker permet à l'équipe d'estimer une story ensemble,
dans la même salle ou à distance. Estimer seul une story, dans son champ **Effort**, fonctionne sans l'app.

| Qui | Ce qu'il fait |
| --- | --- |
| Product Owner, Scrum Master | ouvre un vote sur une story acceptée ou estimée, révèle les cartes, lance un nouveau tour, retient la valeur comme estimation, clôt le vote |
| Scrum Master, membres de l'équipe | joue une carte de l'échelle du projet, et la change jusqu'à la révélation |
| Parties prenantes, personnes hors du projet | rien : elles ne voient pas les votes |

Les administrateurs animent un vote comme le Product Owner, mais ne jouent une carte que s'ils sont Scrum Master
ou membres de l'équipe du projet.

Un vote se mène dans l'onglet **Planning poker** du détail de la story, depuis les onglets Backlog, Releases,
Tableau des tâches ou Kanban, ou avec **Planning poker** dans le menu de la story. Dans les onglets Backlog,
Releases et Kanban, une story dont un vote est ouvert porte une icône d'urne et s'ouvre sur son vote.

![Un vote vu par un membre de l'équipe : les cartes, sa carte et qui a voté](../../../../assets/screenshots/fr/light/poker-vote.png)

1. Le Product Owner ou le Scrum Master clique sur **Ouvrir un vote**. Une story n'a qu'un vote ouvert à la fois.
2. Chaque votant choisit une carte de l'échelle réglée dans les paramètres du projet (Fibonacci de 0 à 89, ou
   entiers de 0 à 20), ou `?` s'il ne sait pas. Tout le monde voit qui a voté ; seul le votant voit sa carte.
3. La personne qui anime clique sur **Révéler les cartes** quand elle veut, que tout le monde ait voté ou non.
4. Après la révélation, elle retient la valeur comme estimation de la story avec **Retenir comme estimation**,
   ce qui clôt le vote ; la carte la plus jouée est proposée. Ou elle lance un **Nouveau tour** après la discussion :
   tout le monde rejoue, et les tours précédents restent listés avec leurs cartes.

Un vote peut aussi être clos sans estimation avec **Clore le vote** ; les cartes d'un tour clos avant sa révélation restent cachées. Les
votes clos restent listés sous le vote, avec leurs tours et l'estimation retenue.

![La vue de l'animateur après le deuxième tour](../../../../assets/screenshots/fr/light/poker-reveal.png)

Toutes les pages ouvertes sur la story suivent le vote en direct. Les mises à jour en direct disent seulement que
le vote a changé, jamais une carte ni qui a agi. Avant la révélation, l'équipe voit qui a voté, mais pas qu'un
votant change sa carte.

Un vote a au plus 20 tours : il faut alors retenir l'estimation ou le clore. Une story garde ses 20 derniers
votes, et en ouvrir un nouveau supprime les plus anciens votes clos. Quand la story quitte le backlog (planifiée,
démarrée, renvoyée au bac à sable), son vote ouvert ne peut plus qu'être clos. Un membre qui perd le rôle de Scrum
Master ou de Membre de l'équipe pendant un tour perd sa carte à la révélation.

Tant que l'app est désactivée, l'onglet est masqué et les votes sont gardés ; réactiver l'app les montre tels
qu'ils étaient.

## Diagrammes draw.io

L'app des diagrammes draw.io permet aux membres qui écrivent les pages
de documentation de dessiner des diagrammes dans l'[éditeur draw.io](/fr/user-guide/docs/drawio/) et de les
modifier ensuite. Le serveur doit aussi avoir draw.io configuré, voir [Éditeur
draw.io](/fr/administration/drawio/).

Les pages, le Markdown, les diagrammes Mermaid, l'historique, les références, les pièces jointes et les
commentaires fonctionnent sans l'app. Tant qu'elle est désactivée, l'éditeur n'a pas de bouton
draw.io. Les diagrammes dessinés avant sont gardés et toujours affichés dans les pages et dans la section **Pièces
jointes**, où vous pouvez les ouvrir ou les supprimer, mais pas en ajouter ni en remplacer.

## Pages liées au code

L'app des pages liées au code lie une page de documentation à des
chemins d'un dépôt GitHub, GitLab, Gitea ou Forgejo du projet. Une revue fusionnée dans la branche
par défaut qui modifie l'un de ces chemins signale la page à relire, jusqu'à ce que quelqu'un la marque relue,
voir [Pages liées au code](/fr/user-guide/docs/code-links/).

Tant que l'app est désactivée, les demandes fusionnées ne signalent plus de pages, le mode écriture n'a pas de
bouton pour poser ou changer un lien, et l'espace de documentation n'a pas de bouton **À relire**. Les liens et les
relectures en attente sont gardés : une page affiche toujours son lien et son avis, et peut être marquée relue.
Lire ou retirer un lien fonctionne sans l'app.

Les apps, les tableaux de rétrospective et le planning poker se pilotent aussi par l'API, voir
[Forges et apps](/fr/api/forges-and-apps/#apps).
