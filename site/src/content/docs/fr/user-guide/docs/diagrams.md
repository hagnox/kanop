---
title: Diagrammes Mermaid
description: "Dessiner des organigrammes, des diagrammes de séquence et d'autres diagrammes Mermaid dans une page."
---

Un bloc de code dont le langage est `mermaid` est dessiné comme un diagramme, sur la page comme dans l'aperçu de
l'éditeur. Le diagramme est du texte de la page : il se modifie comme le reste du corps, ses changements figurent
dans l'historique de la page, et un script ou un client MCP peut en écrire un. Le bouton **Schéma Mermaid** de la barre
d'outils de l'éditeur insère un petit organigramme pour démarrer.

![Une page avec un organigramme dessiné à partir de son bloc Mermaid](../../../../../assets/screenshots/fr/light/docs-diagram.png)

````md
```mermaid
flowchart LR
  Idea[Nouvelle idée] --> Story[Story dans le bac à sable]
  Story --> Sprint{Planifiée ?}
  Sprint -- oui --> Done[Terminée]
  Sprint -- non --> Story
```
````

La syntaxe est celle de Mermaid 11, décrite dans la
[référence de syntaxe Mermaid](https://mermaid.js.org/intro/syntax-reference.html) (en anglais). Les organigrammes,
les diagrammes de séquence et les diagrammes de Gantt sont les plus courants ; les diagrammes de classes, d'états,
entité-association, circulaires, les cartes mentales, les frises chronologiques et les autres types de Mermaid 11
fonctionnent aussi.

````md
```mermaid
sequenceDiagram
  Développeur->>Kanop: Passer la tâche à Terminé
  Kanop-->>Équipe: Mise à jour en direct
```
````

````md
```mermaid
gantt
  dateFormat YYYY-MM-DD
  section Sprint 4
  Arbre des pages :a1, 2026-11-23, 4d
  Diagrammes      :after a1, 3d
```
````

## Modifier un diagramme depuis la page

En [mode écriture](/fr/user-guide/docs/writing/#modes-lecture-et-écriture), **Modifier le diagramme**, dans le coin
supérieur d'un diagramme, ouvre sa source avec un aperçu, même quand le diagramme n'a pas pu être dessiné. Tant que
la source contient une erreur de syntaxe, l'aperçu garde le dernier dessin réussi, sous un avertissement.
L'enregistrement ne remplace que ce bloc et laisse le texte autour tel quel. Si quelqu'un a modifié le même
diagramme entre-temps, rien n'est enregistré et la fenêtre le signale.

## Décrire le diagramme pour les lecteurs d'écran

Un lecteur d'écran annonce un diagramme par son type, par exemple Organigramme. Pour dire ce qu'il montre, ajoutez un
titre, et au besoin une description d'une ligne, sur des lignes à part :

````md
```mermaid
flowchart LR
  accTitle: Étapes du retour arrière
  accDescr: Alerte, gel des déploiements, retour arrière, contrôle des métriques
  A[Alerte] --> B[Gel des déploiements] --> C[Retour arrière] --> D[Contrôle]
```
````

## À quoi s'attendre

Les diagrammes suivent le thème clair ou sombre de Kanop ; un diagramme ne peut pas imposer son propre thème.

Un diagramme s'affiche comme une image : une page reste sûre à ouvrir, quel que soit son auteur. Les liens et les
actions `click` ne sont pas suivis, les libellés sont du texte simple, et un diagramme ne charge rien depuis un
autre site.

Un bloc qui ne se lit pas affiche « Ce diagramme n'a pas pu être dessiné » avec sa source en dessous ; le reste de
la page s'affiche normalement. Un diagramme a 10 secondes pour se dessiner ; au-delà, sa source s'affiche sous
« Ce diagramme a mis trop de temps à se dessiner ». Une page dessine au plus 50 diagrammes : les blocs suivants
restent affichés comme du code.
