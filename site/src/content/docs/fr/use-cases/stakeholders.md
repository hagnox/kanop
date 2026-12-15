---
title: Les parties prenantes suivent l'avancement
description: Donner à des personnes hors de l'équipe un accès en lecture à un projet privé et leur faire suivre des stories par e-mail.
---

Hannah travaille à la comptabilité. Elle veut savoir quand le paiement SEPA sera livré, sans toucher au plan.

## Donner un accès en lecture

Sur un projet privé, le Scrum Master ouvre l'onglet **Membres**, ajoute Hannah et lui donne le rôle **Partie
prenante**. Pour une personne qui n'a pas encore de compte Kanop, invitez plutôt son adresse e-mail sous **Invitations** :
elle crée son compte depuis le lien et reçoit le rôle, voir
[Invitations](/fr/user-guide/projects-and-roles/#invitations).
Un projet public n'a pas de parties prenantes : tout utilisateur connecté peut déjà le lire.

![Membres de Paiements avec leurs rôles](../../../../assets/screenshots/fr/light/members.png)

Une partie prenante voit le backlog, les releases, le tableau des tâches et les graphiques. Elle peut :

- proposer des stories, qui arrivent dans le bac à sable de la Product Owner ;
- commenter les stories, les tâches et les features ;
- suivre des stories.

Elle ne planifie pas, n'estime pas et ne modifie pas les tâches, ni depuis l'interface web, ni par l'API
REST, ni par le serveur MCP.

## Suivre une story

Hannah ouvre « Payer par virement SEPA » et clique sur l'étoile de l'en-tête. Le nombre à côté compte les
abonnés ; survolez-le pour savoir qui ils sont. Vous suivez aussi une story que vous créez ou commentez.

![Détail de la story avec l'étoile de suivi dans l'en-tête](../../../../assets/screenshots/fr/light/story-drawer.png)

Elle pose sa question sous **Commentaires**, et la Product Owner et la développeuse lui répondent dans le même
fil.

![Commentaires de la story](../../../../assets/screenshots/fr/light/story-comments.png)

## E-mails

Les abonnés reçoivent un e-mail quand quelqu'un commente la story ou modifie un commentaire, et quand la story
change d'état, par exemple quand elle est acceptée, planifiée ou terminée. Les changements faits ensemble sont
regroupés : la clôture d'un sprint envoie un e-mail par abonné, pas un par story. L'e-mail est écrit dans la
langue que l'abonné a choisie en dernier dans Kanop.

Hannah peut couper les e-mails dans **Paramètres → Notifications** et continuer à suivre ses stories.

![Page Notifications des paramètres](../../../../assets/screenshots/fr/light/notifications.png)

Les e-mails nécessitent un serveur de messagerie configuré par l'administrateur, voir [Mail](/fr/administration/mail/).
