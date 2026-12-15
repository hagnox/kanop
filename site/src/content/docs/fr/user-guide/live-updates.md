---
title: Mises à jour en direct
description: Ce qui change à l'écran sans recharger, comment plusieurs onglets partagent une connexion, et l'avis affiché quand quelqu'un modifie ce que vous éditez.
---

Kanop affiche les modifications des autres pendant que vous travaillez, sans recharger la page. Une
modification faite dans le navigateur, par l'API REST, le serveur MCP ou la ligne de commande apparaît chez
toutes les personnes qui peuvent lire le projet, y compris celles qui ne font que consulter un projet public.

## Ce qui se met à jour

- Le tableau des tâches, le tableau Kanban et la planification : les stories et les tâches se déplacent,
  apparaissent et disparaissent, et les sprints, releases, features et colonnes suivent.
- Le backlog et l'onglet **Features**.
- Le panneau de détail d'une story, d'une tâche ou d'une feature, avec ses commentaires, ses tests
  d'acceptation, ses tâches et son historique.
- L'onglet **Membres**, le nom du projet, la barre latérale et la cloche des notifications.

Pendant que vous glissez une carte, les modifications reçues attendent que vous la lâchiez : la carte arrive
bien là où vous l'avez posée.

Certains écrans sont lus à l'ouverture et ne suivent pas les modifications : les rapports, l'onglet
**Développement**, les abonnés d'une story, les modèles de story, et les noms et photos des utilisateurs.
Rechargez la page pour les voir changer.

## Quand quelqu'un modifie ce que vous éditez

Si quelqu'un enregistre un champ que vous êtes en train de modifier dans un panneau de détail, un avis apparaît
dans le panneau, par exemple « Modifié par Julien Moreau. ». Vos modifications sont gardées : enregistrez-les
par-dessus l'autre version, ou cliquez sur **Recharger** pour prendre l'autre version. L'avis indique « Modifié
ailleurs. » quand l'auteur n'est pas membre du projet.

Une modification d'un champ que vous ne touchez pas s'affiche sans avis, tout comme n'importe quelle
modification quand vous n'avez aucune saisie en attente.

Certaines modifications ferment ce que vous regardez :

- l'élément ouvert est supprimé : le panneau se ferme et un message indique qui l'a supprimé ;
- sur le tableau des tâches, la tâche ouverte passe dans un autre sprint : son panneau se ferme ;
- le projet est supprimé ou vous perdez l'accès : un message l'indique et vous revenez à la liste des projets ;
- vos rôles dans le projet changent : un message l'indique, et les actions proposées suivent vos nouveaux
  rôles.

## Plusieurs onglets

Un navigateur garde une seule connexion pour tous ses onglets Kanop et partage les modifications entre eux. Ce que
vous changez dans un onglet apparaît dans les autres, et se déconnecter dans un onglet les déconnecte tous. Un
onglet resté connecté sous un autre utilisateur ne reçoit plus rien et vous demande de vous connecter.

## Connexion perdue

Quand la connexion tombe, Kanop se reconnecte seul et rattrape les modifications faites entre-temps. Après plus
de 10 minutes d'absence, chaque écran relit plutôt ses données. Après dix échecs de suite, Kanop cesse
d'essayer : rechargez la page pour vous reconnecter.

Un administrateur peut couper les mises à jour en direct, voir
[Configuration](/fr/administration/configuration/#mises-à-jour-en-direct). Les écrans ne montrent alors les
modifications des autres qu'à leur chargement.
