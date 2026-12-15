---
title: Assistant
description: Interroger l'assistant intégré sur un projet et lui faire préparer des modifications que vous confirmez une à une, avec vos propres droits.
---

L'assistant répond aux questions sur le projet ouvert et prépare des modifications pour vous. Il agit avec vos
droits : il ne lit que ce que vous pouvez lire, et une modification qu'il prépare ne s'applique que si vous auriez
pu la faire vous-même. Un administrateur doit d'abord le relier à un fournisseur de modèles (voir
[Assistant](/fr/administration/assistant/)) ; d'ici là, la barre du haut n'a pas de bouton **Assistant**.

![Panneau de l'assistant à côté du backlog : une question à laquelle il répond à partir des stories, puis le renommage d'une story en attente de confirmation, avec le nom avant et après](../../../../assets/screenshots/fr/light/assistant-panel.png)

## Ouvrir et fermer

Cliquez sur le bouton **Assistant** de la barre du haut, entre la recherche et les notifications, ou appuyez sur `]`
quand vous n'êtes pas en train de saisir dans un champ. Le même bouton, `]`, Échap ou **Fermer l'assistant** le
ferment. Sur un grand écran, le panneau se place à droite et la page se resserre à côté ; sur un écran plus petit,
il s'ouvre par-dessus la page, et sur un téléphone il occupe tout l'écran. Fermer le panneau garde la conversation.

## Contexte

Sous le titre, des pastilles montrent ce qui part avec vos messages : le projet ouvert et, sur le tableau des
tâches, le sprint affiché. Retirez une pastille pour ne pas l'envoyer. Sans projet, l'assistant ne peut que
discuter : il ne lit ni ne modifie aucun élément.

Une conversation appartient au projet où elle a commencé. Ouvrir un autre projet affiche la dernière conversation
de ce projet, ou une nouvelle.

## Poser une question

Tapez votre question et appuyez sur Entrée ; Maj+Entrée passe à la ligne. Une conversation vide propose quelques
questions pour commencer, comme « Quelles tâches sont bloquées, et qui les porte ? ».

Pendant qu'il travaille, le panneau indique ce que l'assistant lit, les stories par exemple, et propose **Arrêter**.
**Arrêter** cesse seulement d'afficher la réponse : ce que l'assistant a déjà fait est gardé et apparaît quand la
conversation est relue.

Chaque lecture figure dans la conversation, avec des liens vers les stories, features et tâches consultées. Un
lien ouvre le détail de l'élément.

## Confirmer une modification

L'assistant ne modifie jamais rien de lui-même. Chaque modification qu'il prépare apparaît sous forme de carte : ce
qu'elle fait, l'élément visé, et chaque valeur avant et après. **Confirmer** l'applique, **Annuler** l'abandonne, et
l'assistant en est informé dans les deux cas. Une suppression nomme l'élément supprimé et son bouton indique
**Supprimer**. Envoyer un nouveau message annule les modifications encore en attente.

Une modification confirmée figure dans l'historique de l'élément et dans le journal d'audit comme faite par vous,
par l'intermédiaire de l'assistant.

## Quand il ne répond pas

| Message | Que faire |
| --- | --- |
| L'assistant est désactivé sur cette instance | demandez à un administrateur |
| L'assistant n'est pas autorisé sur ce projet | continuez sans le projet, ou demandez à un administrateur de l'autoriser |
| La limite d'utilisation de l'assistant est atteinte | attendez la date indiquée, où le compteur repart |
| Le fournisseur du modèle n'a pas répondu | cliquez sur **Réessayer** : votre message est gardé |
| Cette conversation est pleine | commencez une nouvelle conversation |
| Refusé par vos droits | la modification demande un rôle que vous n'avez pas dans ce projet |

## Nouvelle conversation et suppression

Le bouton **Nouvelle conversation** (un crayon) commence une nouvelle conversation sur le même projet.
**Supprimer la conversation** (une corbeille) supprime la conversation affichée et ses messages, après confirmation ; les modifications qu'elle a faites restent. Si une
modification attend votre réponse, confirmez-la ou annulez-la d'abord.
