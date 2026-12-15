---
title: Portefeuilles
description: Suivre plusieurs projets ensemble, avec la release et le sprint en cours de chacun, leurs dates et leur avancement.
---

Un portefeuille regroupe des projets suivis ensemble, par exemple un produit et son application mobile, pour voir
où en est chacun et si leurs dates concordent. **Portefeuilles**, dans la barre du haut (dans le menu de navigation sur un téléphone), liste les portefeuilles dont
vous êtes membre.

## Créer un portefeuille

**Nouveau portefeuille** ouvre une fenêtre :

- **Clé** : lettres et chiffres, 10 au plus, dont au moins une lettre. Deux portefeuilles ne peuvent pas avoir la même
  clé.
- **Nom**, et une **Description** facultative.
- **Cadre** : Scrum ou SAFe.
- **Projets** : les projets dont vous êtes Product Owner, 20 au plus. Un projet appartient au plus à un
  portefeuille : un projet déjà dans un autre portefeuille est refusé.

Vous devenez responsable métier du portefeuille que vous créez. Le serveur peut réserver la création de portefeuilles
aux administrateurs ; la fenêtre le signale alors à l'enregistrement.

![Fenêtre de modification du portefeuille Boutique en ligne, avec ses deux projets](../../../../assets/screenshots/fr/light/portfolio-edit.png)

## La page du portefeuille

La page montre une carte par projet avec :

- sa release courante (celle en cours, sinon la prochaine), avec ses points faits sur les points prévus ;
- son sprint en cours dans cette release, avec ses stories finies sur ses stories.

Cliquez sur une carte pour ouvrir son projet. Un projet auquel vous n'avez pas accès le dit au lieu de montrer son plan.

![Portefeuille Boutique en ligne avec les projets Boutique web et Application mobile et leurs sprints en cours](../../../../assets/screenshots/fr/light/portfolio.png)

## Dates et avancement

À partir de deux projets, un message au-dessus des cartes compare leurs prochaines dates : le début et la fin de chaque
release et de chaque sprint pas encore terminé. Il dit jusqu'à quand les projets ont les mêmes dates, ou nomme les
projets décalés par rapport aux autres. Les projets sans release ni sprint à venir sont laissés de côté ; avec moins de
deux tels projets, il n'y a rien à comparer et le message le dit.

Sous les cartes, **Avancement** trace une ligne par projet : les points terminés dans chaque sprint, à la date de début du
sprint. Un sprint clos compte sa vélocité, le sprint en cours les points des stories déjà terminées. Les projets dont
les sprints sont alignés partagent leurs points sur l'axe. Les projets Kanban, et les projets Scrum sans sprint
commencé, n'ont pas de ligne et sont listés sous le graphique. **Afficher les données** ouvre les mêmes chiffres en
tableau.

![Avancement du portefeuille Boutique en ligne, une ligne par projet](../../../../assets/screenshots/fr/light/portfolio-progress.png)

## Rôles

Un responsable métier modifie le portefeuille avec **Modifier** et le supprime avec **Supprimer**. Supprimer un portefeuille
conserve ses projets, hors de tout portefeuille. Une partie prenante voit la page sans ces actions. Un
administrateur peut modifier tout portefeuille.

Un rôle dans un portefeuille donne aussi un rôle dans ses projets : un responsable métier est Product Owner
de chacun d'eux, une partie prenante y est partie prenante. Ces rôles n'apparaissent pas dans la liste des membres du
projet, et disparaissent quand le membre quitte le portefeuille ou que le projet en sort.

## Membres

**Membres**, en bas de la page, liste les membres avec leur rôle. Un responsable métier change un rôle sur place et
retire un membre après confirmation. Le dernier responsable métier ne peut être ni retiré ni passé partie prenante :
nommez d'abord un autre membre responsable métier.

Pour ajouter quelqu'un, un responsable métier invite une adresse e-mail comme partie prenante ou responsable métier.
L'invitation part par e-mail quand le serveur envoie des messages ; sinon son lien est affiché une fois, à
transmettre. La personne rejoint le portefeuille en l'acceptant. Les invitations en attente sont listées sous le formulaire et peuvent être révoquées.

![Membres du portefeuille Boutique en ligne : Ines Moreau responsable métier, Paul Girard partie prenante, et le formulaire d'invitation](../../../../assets/screenshots/fr/light/portfolio-members.png)

Une partie prenante ne voit que la liste des membres. Un responsable métier qui se passe partie prenante le
confirme d'abord, puis perd tout de suite les actions ; s'il quitte le portefeuille, il revient à la liste des
portefeuilles.

Les portefeuilles sont aussi dans l'API REST (`/api/v1/portfolios`), dans les outils MCP (`list_my_portfolios`,
`create_portfolio`, `update_portfolio`...) et dans la CLI (`kanop my-portfolio list`, `kanop portfolio create`...). Les
dates et l'avancement sont `get_portfolio_alignment` et `get_portfolio_progress` (`kanop alignment get --portfolio`,
`kanop progress get --portfolio`).
