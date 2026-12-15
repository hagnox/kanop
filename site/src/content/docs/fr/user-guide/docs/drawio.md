---
title: Diagrammes draw.io
description: "Dessiner et modifier des diagrammes draw.io dans une page, une fois l'app activée dans le projet et draw.io activé par l'administrateur."
---

Une page peut afficher des diagrammes dessinés dans draw.io (diagrams.net). L'éditeur s'ouvre en plein écran dans
Kanop, et chaque enregistrement range le diagramme dans les pièces jointes de la page. Pour des diagrammes écrits en
texte, qui ne demandent rien, voir [Diagrammes Mermaid](/fr/user-guide/docs/diagrams/).

L'éditeur est l'[app Diagrammes draw.io](/fr/user-guide/apps/#diagrammes-drawio). Il faut l'app activée dans le
projet par son Product Owner ou son Scrum Master, et draw.io activé par l'administrateur, voir
[Éditeur draw.io](/fr/administration/drawio/). Sans ces deux conditions, l'éditeur n'a pas
de bouton draw.io ; les diagrammes déjà dessinés restent affichés et conservés.

## Dessiner un nouveau diagramme

Le Product Owner, le Scrum Master et les membres de l'équipe dessinent des diagrammes en modifiant une page :

1. Placez le curseur à l'endroit du diagramme dans la source.
2. Cliquez sur **Diagramme draw.io** dans la barre d'outils de l'éditeur. Si la page a déjà des diagrammes, un
   menu s'ouvre : choisissez **Nouveau diagramme**.
3. Dessinez. L'éditeur reprend la langue et le thème clair ou sombre de Kanop.
4. Cliquez sur **Enregistrer** pour ranger le diagramme et continuer à dessiner, ou sur **Enregistrer et quitter**
   pour le ranger et fermer l'éditeur.

Le premier enregistrement ajoute un fichier comme `diagramme-1.drawio.svg` aux pièces jointes de la page. À la
fermeture de l'éditeur, `![diagramme-1.drawio.svg](attachment:12)` est écrit au curseur. Remplacez le texte entre
crochets par ce que montre le diagramme, car les lecteurs d'écran le lisent, puis enregistrez la page pour le garder.

## Modifier un diagramme

Vous pouvez rouvrir un diagramme de trois endroits : dans l'éditeur, le menu **Diagramme draw.io** sous **Modifier
un diagramme** ; en mode écriture, le bouton de modification à côté du diagramme ; dans les deux modes,
**Modifier** sur sa ligne de la section **Pièces jointes**. Chaque enregistrement remplace le fichier, et partout où le diagramme apparaît, le nouveau
dessin s'affiche. La source de la page ne change pas.

L'historique de la page n'enregistre pas les changements de dessin : seul le dernier dessin enregistré est gardé.

**Quitter** dans draw.io, ou **Fermer** au-dessus, ferme l'éditeur. Si le dessin a changé depuis le dernier enregistrement,
Kanop demande confirmation. Si draw.io ne répond pas en 30 secondes, un message le signale : l'adresse définie par
l'administrateur n'est pas joignable depuis votre navigateur. Fermez l'éditeur ; la page n'est pas touchée.

## Où le diagramme est gardé

Un diagramme est un seul fichier image qui contient aussi le dessin : le même fichier s'affiche dans la page et se
rouvre dans l'éditeur. Il s'affiche sur fond blanc dans les deux thèmes, et son texte peut paraître plus sobre dans
la page que dans l'éditeur. Le diagramme figure dans la section **Pièces jointes** et compte dans les mêmes limites que les images, voir
[Images et pièces jointes](/fr/user-guide/docs/attachments/). Le dessin circule entre Kanop et draw.io à l'intérieur
de votre navigateur. L'éditeur draw.io lui-même est chargé depuis l'adresse choisie par l'administrateur : le
service public diagrams.net ou un serveur de votre organisation.

## API, MCP et CLI

Un fichier `.drawio.svg` créé ailleurs s'ajoute avec `kind=DRAWIO` : `POST
/api/v1/projects/{id}/docs/pages/{pageId}/attachments`, l'outil MCP `add_doc_attachment` ou
`kanop doc-attachment add`, et se remplace avec `replace_doc_attachment`. Le fichier doit contenir son dessin, dans
l'attribut `content` de la racine SVG. Quand draw.io est désactivé ou que l'app n'est pas active dans le projet, le
serveur refuse les diagrammes. Un [espace](/fr/user-guide/docs/spaces/) n'a pas d'apps et ses pages ne proposent
pas l'éditeur, mais un diagramme envoyé ainsi y est accepté tant que draw.io est activé.
