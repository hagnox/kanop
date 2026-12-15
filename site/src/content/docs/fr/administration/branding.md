---
title: Personnalisation
description: Donner à Kanop le nom, la couleur, le message de connexion, les logos et le favicon de votre organisation depuis un dossier du serveur.
---

Qui déploie Kanop peut lui donner le nom, la couleur et les logos de son organisation. La personnalisation vient
de fichiers placés dans un dossier du serveur et s'applique à toute l'instance, pour chaque utilisateur, avant
comme après la connexion. Sans dossier, Kanop garde sa propre apparence.

| Réglage | Où il apparaît |
| --- | --- |
| Nom du produit, 1 à 40 caractères sur une ligne | l'onglet du navigateur, le libellé du logo de l'en-tête, les pages de connexion et d'inscription, les messages qui nomment le produit, les e-mails, le commentaire que Kanop laisse sur les pull requests et merge requests |
| Couleur de marque, `#rrggbb` | les boutons, les liens, l'onglet actif et les badges, dans les deux thèmes |
| Message de connexion, texte brut de 500 caractères au plus | sous le titre de la page de connexion, avec ses sauts de ligne ; les adresses ne deviennent pas des liens |
| Logo pour fond sombre | l'en-tête, toujours sombre, et la page de connexion en thème sombre |
| Logo pour fond clair | la page de connexion en thème clair, et les e-mails quand c'est un PNG ; sans lui, le logo pour fond sombre |
| Favicon | l'onglet du navigateur |

Les couleurs des états, des features et des tâches, les polices et le CSS sur mesure ne se changent pas.

## Préparer le dossier

```text
/etc/kanop/branding/
  branding.json
  logo-dark.svg      (ou logo-dark.png)
  logo-light.png     (ou logo-light.svg, facultatif)
  favicon.png        (facultatif)
```

`branding.json` contient les textes. Chaque clé est facultative, et une clé absente ou `null` garde la valeur de
Kanop :

```json
{
  "productName": "Acme Payments",
  "brandColor": "#0a7d4f",
  "loginMessage": "Connectez-vous avec votre compte d'entreprise.\nQuestions : it-help@example.org"
}
```

1. Créez le dossier et ses fichiers sur le serveur qui exécute Kanop.
2. Indiquez son chemin dans `KANOP_BRANDING_DIR`, par exemple `/etc/kanop/branding`.
3. Redémarrez Kanop. Le dossier n'est lu qu'au démarrage : chaque modification demande un redémarrage.

Avec le [fichier compose](/fr/administration/existing-postgresql/#docker-compose), ajoutez la variable et un
montage en lecture seule au service `kanop`, puis lancez `docker compose --env-file /etc/kanop/kanop.env up -d`.
Les fichiers doivent être lisibles par l'uid 10001, le compte de l'image.

```yaml
services:
  kanop:
    environment:
      KANOP_BRANDING_DIR: /run/kanop/branding
    volumes:
      - /etc/kanop/branding:/run/kanop/branding:ro
```

Gardez le dossier en gestion de versions avec le reste de votre déploiement. La personnalisation ne se modifie
ni depuis l'application web, ni par l'API REST, ni par MCP.

Chaque élément est vérifié séparément. Un fichier ou un réglage refusé garde la valeur de Kanop pendant que les
autres s'appliquent, et Kanop écrit dans son journal un avertissement qui nomme l'élément et la raison, jamais
le contenu. Kanop démarre toujours, même quand le dossier est absent ou illisible.

## Vérifier dans Kanop

Les administrateurs voient le dossier tel que Kanop l'a lu dans **Paramètres → Instance → Personnalisation**.
La page est en lecture seule : consultez-la après chaque redémarrage qui suit une modification.

![Page Personnalisation : chaque élément avec son fichier source, les couleurs dérivées, les étapes de mise en place et l'aperçu clair de l'en-tête et de la carte de connexion](../../../../assets/screenshots/fr/light/branding.png)

Elle montre :

- chaque élément, tiré du dossier ou valeur de Kanop, avec son fichier et la raison d'un refus ;
- les clés de `branding.json` que Kanop ne lit pas, comme une clé mal orthographiée ;
- les couleurs dérivées de la couleur de marque ;
- un aperçu de l'en-tête, d'une page et de la carte de connexion dans les thèmes clair et sombre ;
- le chemin du dossier et la façon de le mettre en place.

## Couleurs

Les boutons gardent la couleur de marque, avec un texte blanc ou noir, celui qui se lit le mieux dessus. Tous
les autres usages sont vérifiés selon WCAG AA : 4,5:1 pour les liens et le texte actif sur fond clair et sur
fond sombre, 3:1 pour le soulignement de l'onglet actif dans l'en-tête. Une variante qui ne passe pas est
foncée ou éclaircie jusqu'à passer. La carte **Couleurs dérivées** liste chaque variante avec son contraste et
indique si elle a été ajustée.

## E-mails

Chaque e-mail utilise le nom du produit. L'objet commence par `[<nom>]`, l'expéditeur affiche le nom du produit
tandis que l'adresse reste `KANOP_MAIL_FROM`, et la signature se lit `<nom> · <KANOP_PUBLIC_URL>/`.

Quand le logo pour fond clair est un PNG, les e-mails en portent une copie en haut, réduite pour tenir dans
480 × 96 pixels. Sinon, ou quand cette copie dépasse encore 100 Ko, les e-mails sont en texte simple ; dans le
second cas, Kanop écrit un avertissement dans son journal, et les pages affichent toujours le logo. Les liens
de la partie HTML d'un e-mail ne mènent qu'à des pages de cette instance : toute autre adresse, par exemple
dans un commentaire, reste du texte brut. Voir [Mail](/fr/administration/mail/).

## Fichiers

- Logos : `logo-dark` et `logo-light`, en PNG ou SVG, un fichier chacun. Favicon : `favicon.png`, idéalement
  un carré de 32 × 32 pixels ou plus.
- 512 Ko par fichier, 2048 × 2048 pixels au plus pour un PNG. `branding.json` fait 16 Ko au plus, en UTF-8.
- Kanop lit le type dans le contenu, pas dans le nom du fichier. JPEG, WebP et ICO sont refusés.
- Un PNG est réencodé sans ses métadonnées, et réduit à 1024 pixels sur son plus grand côté pour un logo, 256
  pour le favicon. Le résultat doit encore faire 512 Ko au plus : un PNG qui ne reste petit que grâce à un
  encodeur particulier, comme un bruit en noir et blanc, est refusé.
- Un SVG est nettoyé à la lecture : les scripts, gestionnaires d'événements, liens et références externes,
  images incorporées, animations et `foreignObject` sont retirés. Un SVG avec une ligne DOCTYPE est refusé :
  exportez-le de nouveau sans elle, ou supprimez cette ligne.
- Un SVG trop coûteux à dessiner est refusé, avec la raison : des milliers d'éléments, des éléments `use` qui
  copient d'autres `use`, ou des filtres lourds.

Le nom du produit et le message de connexion doivent contenir au moins un caractère visible, et aucun caractère
invisible qui pourrait réordonner ou cacher du texte, par exemple dans le nom de l'expéditeur d'un e-mail. Les
séquences d'emoji et les écritures comme le persan sont acceptées.

## API, MCP et ligne de commande

`GET /api/v1/branding` et les fichiers de logo et de favicon sont publics, pour que la page de connexion
puisse les afficher. Sans dossier, ils renvoient les valeurs de Kanop. Les
administrateurs lisent le dossier tel que Kanop l'a lu avec `GET /api/v1/admin/branding`, voir
l'[API REST](/fr/api/rest/#ressources), ou avec l'outil MCP `check_branding_folder`, qui liste aussi les
fichiers refusés et les clés inconnues. L'outil MCP `get_branding` donne la personnalisation publique à tout
utilisateur, tout comme le [client en ligne de commande](/fr/api/cli/) :

```bash
kanop branding get
```
