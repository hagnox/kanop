---
title: Diagrammes draw.io
description: Activer l'éditeur draw.io des pages de projet, avec le service public ou un conteneur auto-hébergé.
---

Les pages de projet peuvent contenir des diagrammes draw.io. L'éditeur ne fait pas partie de Kanop : le
navigateur l'ouvre dans un cadre depuis une adresse que règle l'administrateur, et le diagramme revient dans
Kanop comme pièce jointe de la page. Tant que cette adresse n'est pas réglée, draw.io est désactivé : le bouton
de l'éditeur est masqué et aucune page ne charge quoi que ce soit depuis draw.io. Les diagrammes Mermaid,
écrits en texte dans la page, fonctionnent dans tous les cas.

L'éditeur demande deux choses : l'adresse réglée sur le serveur, comme décrit plus bas, et dans chaque projet
l'[app Diagrammes draw.io](/fr/user-guide/apps/#diagrammes-drawio), que le Product Owner ou le Scrum Master du
projet active.

## Activer

Indiquez `KANOP_DOCS_DRAWIO_URL` (propriété `kanop.docs.drawio.url`) et redémarrez Kanop :

```bash
KANOP_DOCS_DRAWIO_URL=https://embed.diagrams.net
```

Kanop ajoute alors l'adresse aux cadres que permet sa politique de sécurité du contenu, sous la forme
`frame-src 'self' https://embed.diagrams.net` (voir [En-têtes de sécurité](/fr/administration/deployment/#en-têtes-de-sécurité)).
Il donne aussi l'adresse au navigateur, qui n'accepte les messages de l'éditeur que de cette origine.

La valeur est une origine : un schéma, un nom d'hôte et un port facultatif. Une `/` finale, des majuscules et le
port par défaut (`:443`) sont acceptés et retirés. Tout le reste arrête Kanop au démarrage, et le journal dit
pourquoi :

| Valeur | Pourquoi elle est refusée |
|---|---|
| `http://drawio.example.org` | Le http simple n'est accepté que sur `localhost`. |
| `https://example.org/drawio` | Un chemin, une requête ou un fragment : servez l'éditeur à la racine de son propre nom d'hôte. |
| `https://user:secret@drawio.example.org` | Un nom d'utilisateur ou un mot de passe. |
| `http://127.0.0.1:8085` | Une adresse IP, qu'une politique de sécurité du contenu ne peut pas nommer. Utilisez un nom d'hôte, `localhost` sur cette machine. |
| `https://kanop.example.org` | L'origine de Kanop lui-même (`KANOP_PUBLIC_URL`). Un éditeur à cette adresse atteindrait la session et les pages de l'utilisateur : donnez-lui un autre nom d'hôte ou un autre port. |

## Service public

`https://embed.diagrams.net` est le mode intégré du service public draw.io, géré par draw.io Ltd. Rien à
installer, mais les navigateurs de vos utilisateurs doivent le joindre, et ils chargent l'éditeur depuis un
tiers : vérifiez ses conditions au regard de vos règles avant de l'activer.

## Éditeur auto-hébergé

L'image `jgraph/drawio` sert le même éditeur depuis votre réseau. Ce fichier compose le lance sur
`127.0.0.1:8085`, avec la version fixée par étiquette et condensé. Enregistrez-le sous le nom
`compose.drawio.yml` :

```yaml
name: kanop-drawio

services:
  drawio:
    image: jgraph/drawio:32.7.4@sha256:921c8c2e76778765e37632086c45de50176ff5f17c5b123ff6c1f8dbf96b4da5
    environment:
      DRAWIO_BASE_URL: ${KANOP_DRAWIO_PUBLIC_URL:-http://localhost:8085}
    ports:
      - "127.0.0.1:8085:8080"
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "curl", "-fsS", "-o", "/dev/null", "http://localhost:8080/"]
      interval: 10s
      timeout: 5s
      retries: 12
```

Puis lancez-le depuis le même dossier :

```bash
docker compose -f compose.drawio.yml up -d
```

C'est le navigateur de chaque utilisateur qui ouvre l'éditeur, pas le serveur Kanop : `http://localhost:8085`
ne fonctionne donc que pour un essai sur la machine qui fait tourner les deux. Pour les autres utilisateurs,
publiez le conteneur derrière votre reverse proxy sur un nom d'hôte qui lui est propre, en https, et donnez
cette adresse aux deux :

```bash
KANOP_DRAWIO_PUBLIC_URL=https://drawio.example.org docker compose -f compose.drawio.yml up -d
KANOP_DOCS_DRAWIO_URL=https://drawio.example.org
```

Le bloc serveur nginx se contente de transmettre au conteneur :

```nginx
server {
    listen 443 ssl;
    server_name drawio.example.org;
    ssl_certificate     /etc/nginx/tls/drawio.example.org.crt;
    ssl_certificate_key /etc/nginx/tls/drawio.example.org.key;

    location / {
        proxy_pass http://127.0.0.1:8085;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

N'ajoutez pas d'en-tête `frame-ancestors` ou `X-Frame-Options` qui exclurait Kanop : les pages de Kanop doivent
pouvoir afficher l'éditeur dans un cadre.

Le conteneur ne garde aucune donnée, puisque les diagrammes sont enregistrés dans Kanop. Pour le mettre à jour,
changez ensemble l'étiquette et le condensé dans le fichier compose, puis relancez `up -d`.

## Sans accès à internet

Le conteneur auto-hébergé contient tous les fichiers de l'éditeur : ni le serveur Kanop ni les navigateurs
n'ont besoin d'internet pour modifier des diagrammes. Il suffit d'importer l'image une fois : `docker pull` sur
une machine connectée, puis `docker save` et `docker load`, ou par votre propre registre.

## Vérifier

```bash
curl -sI https://kanop.example.org/ | grep -i content-security-policy
curl -s https://kanop.example.org/api/v1/auth/config
```

La politique doit se terminer par `frame-src 'self' <votre origine draw.io>`, et le `drawioUrl` de la
configuration doit donner la même origine. Il vaut `null` tant que draw.io est désactivé.
