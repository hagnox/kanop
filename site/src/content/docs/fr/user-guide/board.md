---
title: Tableau des tâches
description: Suivre les tâches d'un sprint, leur état, leur responsable et leur temps restant.
---

Dans un projet Scrum, ouvrez **Tableau des tâches** pour suivre le travail de l'équipe pendant un sprint.
Pour changer de sprint, cliquez sur son nom en haut de la page. La liste regroupe les sprints par release.
Sous le titre figurent la release, l'état et les dates du sprint, le temps restant et l'objectif du sprint.
Pendant le sprint, vous voyez aussi le nombre de jours restants.

Chaque story du sprint a sa ligne, après deux lignes de tâches qui n'appartiennent à aucune story :

- **Tâches urgentes** : elles appartiennent au sprint seul, pour le travail qui ne peut pas attendre une story.
- **Tâches récurrentes** : elles reviennent à chaque sprint. **Copier depuis le sprint précédent**, dans cette
  ligne, ajoute les tâches récurrentes du sprint précédent du projet comme nouvelles tâches À faire, avec leur
  description, leurs notes, leur couleur, leurs tags, leur estimation initiale et leur responsable. La copie est
  refusée sur le premier sprint, ou quand le sprint précédent n'a pas de tâche récurrente.

Les colonnes sont À faire, En cours et Terminé, sauf si le projet a [ses propres
colonnes](/fr/user-guide/kanban/#colonnes-des-tableaux). Les
[préférences](/fr/user-guide/projects-and-roles/#préférences) du projet peuvent masquer la ligne des tâches
urgentes ou celle des tâches récurrentes, limiter le nombre de tâches urgentes en cours en même temps, et décider
si une nouvelle tâche revient au membre qui la crée et une tâche démarrée au membre qui la démarre.

Les membres de l'équipe, le Product Owner et le Scrum Master modifient les tâches ; les parties prenantes voient
le tableau en lecture seule. Vous pouvez ajouter des tâches avant le début du sprint, mais elles ne changent de
colonne qu'une fois le sprint en cours. Quand le sprint est terminé, le tableau passe en lecture seule.

![Tableau des tâches du sprint 2 : une ligne par story, une tâche bloquée dans À faire, des tâches en cours et terminées](../../../../assets/screenshots/fr/light/board.png)

## Retrouver une tâche

La recherche garde les tâches dont le nom contient le texte, ou la tâche qui porte ce numéro (`12` ou `#12`).
Cliquez sur des avatars pour ne garder que les tâches de ces personnes ; celles qui ont quitté le projet mais
tiennent encore des tâches sont dans le menu `+N`, sous **Anciens membres**. Le menu de filtre propose **Toutes
les tâches**, **Mes tâches**, **Tâches libres** et **Tâches bloquées**, chacun avec son nombre de tâches. Les
filtres se cumulent. Le bouton graphique, au bout de la barre, ouvre les [graphiques](/fr/user-guide/charts/) du
sprint.

Une carte montre le numéro et le nom de la tâche, la feature de sa story (en puce colorée et sur le bord gauche
de la carte), ses tags, son reste à faire tant qu'elle n'est pas terminée, et son responsable. Les tâches
urgentes et récurrentes n'ont pas de story, donc pas de feature. Une tâche peut aussi avoir sa propre couleur,
choisie dans son champ **Couleur** comme pour une [story](/fr/user-guide/backlog/) : sa carte en est alors
remplie, et la puce indique toujours la feature.

![Cartes de tâche remplies de leur couleur rose, la feature indiquée par sa puce](../../../../assets/screenshots/fr/light/board-task-colour.png)

## Travailler sur une tâche

- Ajoutez une tâche avec la carte **+** au bout de la cellule À faire d'une ligne. Dans une ligne de tâches
  urgentes ou récurrentes vide, utilisez **Ajouter une tâche urgente** ou **Ajouter une tâche récurrente**, à
  côté du titre de la ligne.
- Cliquez sur **Prendre** pour devenir responsable d'une tâche libre, et sur **Ne plus s'en occuper** pour la
  libérer. Une tâche tenue par quelqu'un d'autre ne peut pas être prise : son responsable la libère d'abord, ou
  le Product Owner ou le Scrum Master si elle est abandonnée. Chaque changement de responsable reste dans
  l'historique de la tâche.
- Faites glisser une tâche vers une autre colonne, ou utilisez **Déplacer vers...** au clavier.
- Mettez à jour le temps restant, en heures. Mettre à 0 le temps restant d'une tâche en cours la termine.
- Quand une tâche est coincée, choisissez **Bloquer** dans le menu **...** de sa carte ou du panneau de détail. Un
  badge rouge marque sa carte jusqu'à ce que quelqu'un la débloque. Les tâches urgentes portent un badge orange.

Dans le projet d'exemple Peetic, un développeur prend ainsi « Écrire la page de recherche » dans la ligne de
« Chercher des profils par race », la fait glisser dans En cours, puis baisse son temps restant chaque jour.

Le menu **...** d'une carte, comme celui du panneau de détail, liste ce que vous pouvez faire de la tâche :

- **Copier** ajoute une copie de la tâche dans À faire, sur la même ligne, avec sa description, ses notes, sa
  couleur, ses tags et son responsable. Les commentaires et les fichiers ne sont pas copiés.
- **Transformer en story** fait de la tâche une story du bac à sable, avec sa description, ses notes, ses tags,
  ses commentaires et ses fichiers, puis supprime la tâche. La confirmation renvoie vers la nouvelle story.
- **Déplacer vers n'importe quelle story...** range la tâche sous une autre story ouverte, voir plus bas.
- **Supprimer** efface la tâche.

**Transformer en story** et **Supprimer** sont réservés au Product Owner, au Scrum Master, et au responsable ou
au créateur d'une tâche non terminée. Une tâche terminée ne peut pas devenir une story, quel que soit votre
rôle. Le déplacement vers une autre story suit la règle d'un changement d'état : le Product Owner, le
Scrum Master, le responsable ou le créateur, ou tout le monde quand personne ne tient la tâche.

### Déplacer une tâche vers une autre story

**Déplacer vers n'importe quelle story...** accepte toute story ouverte de ce sprint, d'un sprint suivant ou pas
encore planifiée. Tapez une partie d'une clé ou d'un nom pour la trouver : la liste montre d'abord ce sprint,
puis chaque autre sprint sous son nom, puis les stories pas encore planifiées. La tâche garde ses notes, son
temps restant, ses tags, ses commentaires et son historique. Si la nouvelle story n'est pas dans le sprint en
cours, la tâche quitte le tableau et repasse À faire. Une tâche terminée, ou d'une story terminée, ne se
déplace pas.

Dans un projet Kanban, la liste montre d'abord les stories du tableau Kanban, puis celles du bac à sable. La
tâche garde son état sous une story du tableau et repasse À faire sous une story du bac à sable.

![Choix de la story dans « Déplacer vers n'importe quelle story », les stories ouvertes rangées par sprint](../../../../assets/screenshots/fr/light/board-move-to-story.png)

### Ouvrir une tâche ou la partager

Un clic sur une tâche l'ouvre dans le panneau de détail, avec ses onglets **Détails**, **Commentaires**,
**Historique** et **Développement**. Un clic sur la story en début de ligne ouvre la story. Les messages
désignent une tâche par sa clé, par exemple `SHOP-T88` : c'est la clé qu'affiche le panneau et que reprennent
les messages de commit.

L'adresse de la page nomme le sprint et la tâche ou la story ouverte avec son onglet : collez-la dans une
discussion, le lien ouvre le sprint qui contient l'élément, par exemple `.../projects/SHOP/board?task=88`.

## La story en tête de sa ligne

Le début d'une ligne résume sa story : clé, nom et tags, effort (ou « ? » si elle n'est pas estimée), état et
temps restant. Une fois la story en cours, il montre aussi l'état de ses tests d'acceptation et une barre de ses
tâches terminées. Des compteurs donnent le nombre de pages de documentation qui citent la story, puis de
commentaires, de tests d'acceptation et de tâches ; chacun ouvre la story sur l'onglet correspondant.

Le menu à côté regroupe les actions utiles dans un sprint : **Détails**, **Marquer comme terminée** ou **Marquer
comme en cours**, **Décaler au sprint suivant**, **Copier**, **Copier le lien permanent** et **Déplanifier**.
Vous ne voyez que celles que votre rôle permet : déplacer la story d'un sprint à l'autre revient au
Product Owner et au Scrum Master, **Copier** à l'équipe et au Product Owner. Déplanifier une story en cours
demande confirmation, tout comme **Marquer comme terminée** quand des tâches sont ouvertes ou que des tests
d'acceptation n'ont pas tous réussi.

## Tâches et stories terminées

Pendant le sprint, la cellule Terminé d'une ligne se replie quand elle contient 5 tâches terminées ou plus, ou
quand sa story est terminée. **Afficher les N tâches finies** la déplie.

Une story est terminée quand sa dernière tâche l'est, sauf si le projet a désactivé la préférence **Story
terminée avec sa dernière tâche** (voir les [préférences](/fr/user-guide/projects-and-roles/#préférences)). Vous
pouvez aussi la marquer terminée depuis le tableau : ses tâches ouvertes passent à Terminé et ses tests
d'acceptation à Réussi. Une story terminée peut être rouverte tant que le sprint est en cours.

![Le même tableau des tâches sur un écran de 768 px de large](../../../../assets/screenshots/fr/light/board-768.png)
