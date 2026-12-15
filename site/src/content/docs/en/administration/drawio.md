---
title: draw.io diagrams
description: Turn on the draw.io editor of project pages, with the public service or a self-hosted container.
---

Project pages can hold draw.io diagrams. The editor is not part of Kanop: the browser opens it in a frame from
an address the administrator sets, and the diagram is saved back to Kanop as an attachment of the page. Until
that address is set, draw.io is off: the editor button is hidden and no page loads anything from draw.io.
Mermaid diagrams, written as text in the page, work in every case.

The editor needs two things: the address set on the server, as described below, and in each project the
[draw.io diagrams app](/en/user-guide/apps/#drawio-diagrams), which the project's Product Owner or Scrum Master
enables.

## Turn it on

Set `KANOP_DOCS_DRAWIO_URL` (property `kanop.docs.drawio.url`) and restart Kanop:

```bash
KANOP_DOCS_DRAWIO_URL=https://embed.diagrams.net
```

Kanop then adds the address to the frames its content security policy allows, as
`frame-src 'self' https://embed.diagrams.net` (see [Security headers](/en/administration/deployment/#security-headers)).
It also gives the address to the browser, which accepts the editor's messages from that origin only.

The value is an origin: a scheme, a host name and an optional port. A trailing `/`, upper case letters and the
default port (`:443`) are accepted and dropped. Anything else stops Kanop at startup, and the log says why:

| Value | Why it is refused |
|---|---|
| `http://drawio.example.org` | Plain http is accepted only on `localhost`. |
| `https://example.org/drawio` | A path, query or fragment: serve the editor at the root of its own host name. |
| `https://user:secret@drawio.example.org` | A user name or password. |
| `http://127.0.0.1:8085` | An IP address, which a content security policy cannot name. Use a host name, `localhost` on this machine. |
| `https://kanop.example.org` | Kanop's own origin (`KANOP_PUBLIC_URL`). An editor there would reach the user's session and pages: give it another host name or port. |

## Public service

`https://embed.diagrams.net` is the embed mode of the public draw.io service, run by draw.io Ltd. There is
nothing to install, but your users' browsers must reach it, and they load the editor from a third party: check
its terms against your rules before you turn it on.

## Self-hosted editor

The `jgraph/drawio` image serves the same editor from your network. This compose file runs it on
`127.0.0.1:8085`, with the version pinned by tag and digest. Save it as `compose.drawio.yml`:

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

Then start it from the same folder:

```bash
docker compose -f compose.drawio.yml up -d
```

Each user's browser opens the editor, not the Kanop server, so `http://localhost:8085` only works for a trial
on the machine that runs both. For other users, publish the container behind your reverse proxy on a host name
of its own, in https, and give that address to both:

```bash
KANOP_DRAWIO_PUBLIC_URL=https://drawio.example.org docker compose -f compose.drawio.yml up -d
KANOP_DOCS_DRAWIO_URL=https://drawio.example.org
```

The nginx server block only forwards to the container:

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

Do not add a `frame-ancestors` or `X-Frame-Options` header that leaves Kanop out: the Kanop pages must be able
to frame the editor.

The container keeps no data, since diagrams are stored in Kanop. To upgrade it, change the tag and the digest
together in the compose file, then run `up -d` again.

## Without internet access

The self-hosted container holds every file of the editor, so neither the Kanop server nor the browsers need
internet access to edit diagrams. You only bring the image in once: `docker pull` on a connected machine, then
`docker save` and `docker load`, or through your own registry.

## Check

```bash
curl -sI https://kanop.example.org/ | grep -i content-security-policy
curl -s https://kanop.example.org/api/v1/auth/config
```

The policy must end with `frame-src 'self' <your draw.io origin>`, and `drawioUrl` in the configuration must
give the same origin. It is `null` while draw.io is off.
