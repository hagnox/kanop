---
title: Pages liées au code
description: "Lier une page à des chemins d'un dépôt, voir quand des modifications fusionnées la rendent obsolète, et la marquer relue."
---

Une page qui documente du code peut être liée à un dépôt du projet et aux chemins qu'elle décrit. Quand une pull
request ou une merge request qui modifie l'un de ces chemins est fusionnée dans la branche par défaut du dépôt, la
page est signalée à relire, avec un lien vers la demande, jusqu'à ce que quelqu'un la marque relue.

C'est l'app [Pages liées au code](/fr/user-guide/apps/#pages-liées-au-code). Le Product Owner ou le Scrum
Master l'active dans le projet. Elle fonctionne avec les dépôts
GitHub, GitLab, Gitea et Forgejo [liés au projet](/fr/user-guide/repositories/#lier-des-dépôts), une fois leur
webhook configuré : c'est lui qui annonce les demandes fusionnées. Bitbucket n'indique pas les fichiers modifiés par
une demande : ses dépôts ne peuvent donc pas être liés.

## Lier une page

Le Product Owner, le Scrum Master et les membres de l'équipe lient une page en la
[modifiant](/fr/user-guide/docs/writing/) :

1. Ouvrez la page et cliquez sur **Modifier**.
2. Sous le titre de la page, cliquez sur **Lier au code**.
3. Choisissez le **Dépôt**.
4. Tapez chaque chemin dans **Chemins** et appuyez sur Entrée après chacun.
5. Cliquez sur **Enregistrer**.

Un chemin part de la racine du dépôt. C'est un fichier (`docs/setup.md`), un dossier, `src/auth` couvrant tout ce
qu'il contient, ou un motif : `*` correspond à un niveau de dossier, `**` à toute profondeur, `?` à un caractère.
Une page prend au plus 20 chemins.

Sous le titre de la page, la ligne **Documente** affiche ensuite le dépôt, avec un lien vers la forge, et les chemins.
En mode écriture, **Modifier le lien**, sur cette ligne, change le dépôt ou les chemins. Changer de dépôt abandonne les
relectures en attente. **Retirer le lien**, dans la même fenêtre, retire le lien après confirmation : la page n'est plus
signalée et ses relectures en attente sont abandonnées.

## Une page à relire

Quand une demande fusionnée modifie un chemin lié, la page affiche **À relire** à côté de sa référence, et un encadré
au-dessus du texte liste les demandes fusionnées avec leur numéro, leur titre et leur date de fusion. Chacune ouvre
la demande sur la forge. Une demande signale la page une seule fois, quel que soit le nombre de ses chemins
modifiés.

![Une page à relire, avec les demandes fusionnées et les chemins qu'elle documente](../../../../../assets/screenshots/fr/light/docs-code-review.png)

Lisez les modifications, mettez la page à jour si besoin, puis cliquez sur **Marquer relue** dans l'encadré : le badge
et l'encadré disparaissent jusqu'à la prochaine modification fusionnée. Les parties prenantes et les lecteurs d'un
projet public voient l'encadré sans le bouton.

## Pages à relire

**À relire**, en haut de l'onglet **Docs** du projet, liste toutes les pages à relire avec leur dépôt et les demandes
fusionnées, et indique leur nombre. Le nom d'une page ouvre la page, et **Marquer relue** la retire de la liste. Le
bouton n'apparaît que tant que l'app est activée dans le projet.

![La liste des pages à relire](../../../../../assets/screenshots/fr/light/docs-reviews.png)

Quand l'app est désactivée, une page n'a plus de bouton **Modifier le lien**. Son lien peut encore être retiré, et la
page marquée relue, par l'API.

## API et MCP

| Action | REST | MCP |
| --- | --- | --- |
| Lire le lien d'une page | `GET /api/v1/projects/{id}/docs/pages/{pageId}/code-link` | `get_doc_page_code_link` |
| Lier une page | `PUT /api/v1/projects/{id}/docs/pages/{pageId}/code-link` | `set_doc_page_code_link` |
| Retirer le lien | `DELETE /api/v1/projects/{id}/docs/pages/{pageId}/code-link` | `delete_doc_page_code_link` |
| Marquer une page relue | `POST /api/v1/projects/{id}/docs/pages/{pageId}/reviewed` | `mark_doc_page_reviewed` |
| Lister les pages à relire | `GET /api/v1/projects/{id}/docs/reviews` | `list_doc_page_reviews` |

Lier une page demande l'app, et un dépôt Bitbucket Cloud ne peut pas être lié. Le détail est dans les
pages [API REST](/fr/api/rest/) et [Serveur MCP](/fr/api/mcp/).
