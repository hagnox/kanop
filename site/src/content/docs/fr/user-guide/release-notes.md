---
title: Notes de version
description: Générer les notes d'un sprint ou d'une release à partir de ses stories terminées, et écrire les modèles de notes.
---

Kanop rédige des notes de version à partir des stories terminées d'un sprint ou d'une release, selon un modèle de
notes en Markdown ou en HTML, prêtes à coller dans votre changelog ou dans l'annonce d'une version.

## Générer les notes

**Générer les notes** se trouve dans le menu « ... » d'une release et d'un sprint. La fenêtre prend le premier
modèle ; choisissez-en un autre pour voir son résultat. Les notes de sprint listent les stories terminées du
sprint dans l'ordre du backlog, celles de release les stories de tous ses sprints. **Copier** met le texte dans le
presse-papiers, **Télécharger** enregistre un fichier `.md` ou `.html` nommé d'après le projet et la release ou le
sprint. Tous les membres peuvent générer des notes, parties prenantes comprises.

![Notes d'une release générées avec le modèle Markdown](../../../../assets/screenshots/fr/light/generate-notes.png)

## Modèles de notes

Les modèles sont dans **Paramètres du projet → Modèles de notes**. Un nouveau projet en a deux, Release notes
(Markdown) et Release notes (HTML), chacun avec une section New features pour les user stories et une section
Bug fixes pour les défauts. Le Product Owner et le Scrum Master créent, modifient et suppriment les modèles ; les
autres membres peuvent les ouvrir et les lire. Quand le projet n'a aucun modèle, la fenêtre **Générer les notes**
le signale et renvoie le Product Owner et le Scrum Master vers cette page.

![Page Modèles de notes avec le modèle Markdown ouvert dans l'éditeur](../../../../assets/screenshots/fr/light/notes-templates.png)

Un modèle comprend :

- un nom, unique dans le projet ;
- un format, Markdown ou HTML, qui décide de l'échappement des valeurs et de l'extension du fichier ;
- un en-tête et un pied de page, écrits avant et après les sections ;
- jusqu'à 20 sections, dans l'ordre. Faites glisser leur poignée, ou utilisez les boutons monter et descendre,
  pour les réordonner.

Une section liste les stories terminées d'un type de story, ou de **Tous les types**, qui portent l'un de ses
tags ; une section sans tag prend toutes les stories. Elle écrit une ligne par story entre son propre en-tête et
son pied, et disparaît quand aucune story ne correspond. Cette ligne est elle-même un modèle, construit avec ces
variables :

| Variable | Valeur |
| --- | --- |
| `{project.key}`, `{project.name}` | Clé et nom du projet |
| `{release.name}`, `{release.startDate}`, `{release.endDate}` | Release des notes, ou du sprint |
| `{sprint.number}`, `{sprint.goal}`, `{sprint.startDate}`, `{sprint.endDate}` | Sprint des notes ; vide dans les notes de release |
| `{sprint.deliveredVersion}` | Version livrée du sprint ; vide dans les notes de release |
| `{story.ref}`, `{story.uid}` | Référence (`SHOP-12`) et numéro (`12`) de la story, dans une ligne seulement |
| `{story.name}`, `{story.type}`, `{story.effort}` | Nom, type et points de la story, dans une ligne seulement |
| `{story.url}` | Adresse de la story dans Kanop, dans une ligne seulement |
| `{story.feature}`, `{story.sprint}` | Feature et sprint de la story, dans une ligne seulement |

Les valeurs sont échappées selon le format : un nom de story ne peut pas casser le Markdown ou le HTML. Une
variable que Kanop ne connaît pas reste telle quelle.

Les modèles et les notes sont aussi disponibles par l'[API REST](/fr/api/rest/) et les
[outils MCP](/fr/api/mcp/) `generate_sprint_notes` et `generate_release_notes`.
