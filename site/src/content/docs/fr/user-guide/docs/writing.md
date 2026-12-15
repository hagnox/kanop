---
title: Rédiger des pages
description: "Modifier une page ou l'une de ses sections en Markdown avec un aperçu en direct, citer stories, tâches et features, et enregistrer quand quelqu'un d'autre a modifié la page en même temps."
---

Une page s'écrit en Markdown et s'affiche mise en forme. Le Product Owner, le Scrum Master et les membres de
l'équipe la modifient ; les parties prenantes et les lecteurs d'un projet public la lisent. La création, le
déplacement et la suppression des pages sont décrits dans [Pages de documentation](/fr/user-guide/docs/).

## Modes lecture et écriture

Une page s'ouvre en mode lecture, avec le texte seul. **Modifier**, en haut à droite, passe en mode écriture : chaque
section reçoit un bouton de modification à côté de son titre, chaque diagramme un bouton dans son coin supérieur,
et la section sous le pointeur est encadrée pour montrer ce que le bouton va modifier. **Terminer** revient au mode
lecture.

![Une page en mode écriture : un bouton de modification à côté de chaque titre et dans le coin du diagramme, la section pointée encadrée](../../../../../assets/screenshots/fr/light/docs-write-mode.png)

Le mode écriture figure dans l'adresse (`?mode=edit`) : un rechargement ou un lien envoyé à un autre membre rouvre
la page de la même façon. Une partie prenante ou un lecteur public qui ouvre ce lien arrive en mode lecture.

## Modifier toute la page

**Modifier tout (source)**, en mode écriture, ouvre l'éditeur sur la page entière : le titre, une barre d'outils, la
source Markdown et un aperçu qui suit votre saisie. Quand la place le permet, la source et l'aperçu sont côte à
côte et l'aperçu suit la section où se trouve le curseur ; sinon, les onglets **Écrire** et **Aperçu** passent de l'un à
l'autre. Une page vide affiche **Écrire la page** à la place.

![L'éditeur de page à 1440 px : titre, barre d'outils, onglets Écrire et Aperçu au-dessus de la source Markdown](../../../../../assets/screenshots/fr/light/docs-editor.png)

**Enregistrer** crée une nouvelle version de la page. **Annuler** abandonne vos modifications, en demandant confirmation
s'il y en a. Les deux ramènent au mode écriture. Ctrl+S enregistre (Cmd+S sur macOS).

## Modifier une section

Sur une longue page, ne modifiez que la section utile : cliquez sur le bouton à côté de son titre. La section
s'ouvre dans un éditeur à sa place dans la page, avec sa source, un aperçu, **Enregistrer** et **Annuler**. Elle va de son
titre jusqu'au titre suivant de même niveau ou de niveau supérieur, sous-sections comprises. Le texte avant le
premier titre forme aussi une section, avec son bouton au début de sa première ligne. Les titres soulignés, et ceux
placés dans une liste ou une citation, ne commencent pas de section.

![Une section ouverte dans son éditeur à sa place, le reste de la page tel qu'il se lit](../../../../../assets/screenshots/fr/light/docs-section-edit.png)

Vous pouvez ouvrir plusieurs sections à la fois. **Enregistrer** n'écrit que la section concernée ; les autres restent
ouvertes avec votre saisie. **Annuler** ou Échap demande confirmation avant d'abandonner des modifications. Une section
ne s'ouvre pas tant qu'une section qui la contient, ou qu'elle contient, est ouverte : enregistrez ou annulez
celle-ci d'abord.

**Terminer**, **Modifier tout (source)** et quitter la page demandent quoi faire des sections modifiées :
**Tout enregistrer**, **Tout abandonner** ou **Continuer la saisie**. **Tout enregistrer** les enregistre dans l'ordre et s'arrête à la première qui
échoue : les sections déjà enregistrées se ferment, les autres restent ouvertes.

## Ajouter une section

En mode écriture, **Ajouter une section** apparaît sous la section que vous pointez ou atteignez au clavier, et
toujours en fin de page ; sur un écran tactile, ces boutons restent affichés. Indiquez le titre et son niveau, puis
écrivez le texte avec la même barre d'outils et le même aperçu que pour une section. **Ajouter la section** la place
après cette section et ses sous-sections, sans rien changer d'autre à la page.

![Ajout d'une section en fin de page : titre, niveau, texte et aperçu de la nouvelle section](../../../../../assets/screenshots/fr/light/docs-section-add.png)

## La barre d'outils

La barre d'outils agit sur le texte sélectionné, ou insère un texte provisoire à remplacer. Ctrl+Z annule ses
changements comme une saisie.

| Bouton | Écrit | Raccourci |
| --- | --- | --- |
| **Titre** | `## `, puis `### `, puis plus de titre, à chaque clic | |
| **Gras**, **Italique** | `**texte**`, `_texte_` ; un second clic les retire | Ctrl+B, Ctrl+I |
| **Liste à puces**, **Liste numérotée** | `- ` ou `1. ` devant chaque ligne sélectionnée | |
| **Lien** | `[texte](https://)` | Ctrl+K |
| **Code** | `` `code` ``, ou un bloc délimité quand la sélection couvre plusieurs lignes | |
| **Tableau** | un tableau à deux colonnes | |
| **Schéma Mermaid** | un diagramme de départ, voir [Diagrammes Mermaid](/fr/user-guide/docs/diagrams/) | |
| **Référence** | une référence choisie dans une liste, voir plus bas | |

## Markdown

Les pages suivent CommonMark, tableaux compris. Les adresses comme `https://example.com` deviennent des liens, et
les liens vers d'autres sites s'ouvrent dans un nouvel onglet. Le HTML tapé dans la source s'affiche comme du
texte, il n'est jamais exécuté. Une page n'affiche que ses propres images, voir [Images et pièces
jointes](/fr/user-guide/docs/attachments/). Un corps contient au plus 512 Ko de texte ; l'éditeur prévient avant
que vous en enregistriez davantage.

## Références

`SHOP-12` (story), `SHOP-T12` (tâche), `SHOP-F3` (feature) et `SHOP-D4` (page) deviennent des liens, `SHOP` étant la clé
du projet. Les éléments d'autres projets fonctionnent aussi. Une référence à un élément qui n'existe pas, ou que le
lecteur ne peut pas voir, reste du texte simple : une page ne révèle jamais un élément d'un projet privé.

**Référence**, dans la barre d'outils, liste les pages du projet. Tapez au moins deux caractères pour chercher aussi
les stories, tâches et features de tous les projets que vous pouvez lire. Le choix d'un élément écrit sa référence
au curseur.

## Quelqu'un d'autre modifie la même page

La page que vous lisez affiche les enregistrements des autres membres sans rechargement. Pendant que vous modifiez,
votre texte n'est jamais remplacé : un message indique qui a enregistré, et **Recharger** prend sa version à la place
de la vôtre.

Si vous enregistrez après quelqu'un d'autre, Kanop demande quoi garder :

| Choix | Résultat |
| --- | --- |
| **Copier mon texte et recharger** | Votre texte va dans le presse-papiers et l'éditeur montre la version enregistrée, pour fusionner à la main |
| **Recharger** | L'éditeur montre la version enregistrée ; vos modifications sont abandonnées |
| **Écraser** | Votre texte devient la version suivante ; l'autre reste dans l'[historique de la page](/fr/user-guide/docs/history/) |

Deux membres qui modifient deux sections différentes voient tous deux leur enregistrement aboutir. La question ne
se pose que si quelqu'un a changé la section que vous enregistrez, et **Écraser** ne remplace alors que cette section.
Si son titre a été renommé ou retiré entre-temps, un message indique que la section n'est plus sur la page. Une
nouvelle section est ajoutée même si quelqu'un a changé une autre partie de la page ; s'il a changé la section
après laquelle elle va, vous choisissez entre **Ajouter quand même**, **Recharger**, et **Copier mon texte et recharger**.

Quitter la page ou fermer l'onglet avec des modifications non enregistrées demande confirmation.

## Commentaires

La section **Commentaires**, sous la page, fonctionne comme sur une story : tout lecteur du projet lit les
commentaires, et tout membre, parties prenantes comprises, peut en ajouter. Voir
[Commentaires](/fr/user-guide/comments/) pour savoir qui les modifie et les supprime. Un commentaire en cours de
saisie compte comme une modification non enregistrée.

![Commentaires sous une page : deux commentaires et le champ pour en ajouter un](../../../../../assets/screenshots/fr/light/docs-comments.png)

Les commentaires ne sont pas des versions de la page : ils n'apparaissent pas dans son historique et ils sont
supprimés avec elle.

## API, MCP et CLI

| Action | REST | Outil MCP | CLI |
| --- | --- | --- | --- |
| Lire une page | `GET /api/v1/projects/{id}/docs/pages/{pageId}` | `get_doc_page` | `kanop doc-page get` |
| Enregistrer le titre et le corps | `PUT .../docs/pages/{pageId}` avec `{title, body, baseVersion}` | `update_doc_page` | `kanop doc-page update` |
| Lister les commentaires | `GET /api/v1/projects/{id}/doc-pages/{pageId}/comments` | `list_comments` avec `targetType` `DOC_PAGE` | `kanop comment list --target-type DOC_PAGE --target <pageId>` |
| Ajouter un commentaire | `POST .../doc-pages/{pageId}/comments` avec `{body}` | `add_comment` avec `targetType` `DOC_PAGE` | `kanop comment add --target-type DOC_PAGE --target <pageId> --body "..."` |

Comme dans l'éditeur, un enregistrement parti d'une version plus ancienne de la page est refusé et ne change rien.
Voir [API REST](/fr/api/rest/), [Serveur MCP](/fr/api/mcp/) et [CLI](/fr/api/cli/).
