---
title: Forges
description: Server side of the Code page, with the encryption key, the forge hosts Kanop may call, webhook settings on the forge, and how Kanop reads CI statuses from Gitea and Forgejo.
---

Projects link their GitHub, GitLab, Gitea, Forgejo and Bitbucket Cloud repositories on the
[Code page](/en/user-guide/repositories/). This page covers what the administrator sets up for it on the
Kanop server and on the forge. The settings are listed in [Configuration](/en/administration/configuration/#forges-and-assistant).

## Encryption key

Each forge connection holds an API token and a webhook secret, stored encrypted. Set `KANOP_SCM_ENCRYPTION_KEY`
to the base64 of a 32-byte key (`openssl rand -base64 32`) before anyone creates a connection. Without it,
Kanop refuses to save a forge connection with its secrets.

Back the key up with the keystore, apart from the database dumps. Kanop keeps no previous key: with a new or
lost key, the stored secrets can no longer be read, and each connection needs its token and webhook secret
entered again. The same key also encrypts the assistant's provider API key when
`KANOP_ASSISTANT_ENCRYPTION_KEY` is not set.

## Allowed hosts

Kanop calls only the forge hosts listed on the server:

- `KANOP_SCM_ALLOWED_HOSTS` for a forge on the public internet. Its name must resolve to public addresses.
  The default is `github.com,gitlab.com,bitbucket.org`.
- `KANOP_SCM_INTERNAL_HOSTS` for a forge on your own network. Its name may also resolve to loopback, private
  (10/8, 172.16/12, 192.168/16, 100.64/10) or IPv6 unique local (fc00::/7) addresses.

Both take comma-separated entries: `host` for any port, `host:port` for one port. Calls use https; write
`http://host[:port]` to allow plain http for that entry only, for example
`KANOP_SCM_INTERNAL_HOSTS=http://gitlab.intranet:8080`. Link-local and reserved addresses, such as a cloud
metadata service, are refused for every host.

Kanop connects to the address it checked, so a DNS answer that changes after the check cannot send the call
elsewhere. It follows no redirect, and one timeout (`kanop.scm.http-timeout`, 10 s) covers the whole call.
When the host of a connection resolves to a refused address, calls to the forge fail with
`SCM_BASE_URL_NOT_ALLOWED`.

## Webhooks on the forge side

The forge sends its events to `<KANOP_PUBLIC_URL>/api/v1/scm/webhooks/<id>`. Kanop checks the signature of
every delivery before reading it, refuses it when it does not match, and records a delivery received twice
only once.

Some forges block webhooks to a local network by default. On a self-managed GitLab, enable "Allow requests to
the local network from webhooks and integrations" in the admin area. On Gitea and Forgejo, list the Kanop host
in `ALLOWED_HOST_LIST` of the `[webhook]` section of `app.ini` (`FORGEJO__webhook__ALLOWED_HOST_LIST` or
`GITEA__webhook__ALLOWED_HOST_LIST` in a container).

The connection type decides which event header Kanop reads: `X-Gitea-Event` for Gitea, `X-Forgejo-Event` for
Forgejo. Forgejo also sends the Gitea headers, so a Gitea connection works with a Forgejo server too, without
the CI status of Forgejo Actions. Bitbucket Cloud signs its deliveries in `X-Hub-Signature` and names the event
in `X-Event-Key`; a Redeliver from Bitbucket is recorded once.

## CI statuses from Gitea and Forgejo

Forgejo sends no webhook for commit statuses, so for Gitea and Forgejo repositories Kanop also reads them from
the forge, with the connection's token (its `write:repository` scope covers it). Kanop reads the statuses of
each commit linked in the last 24 hours, and of the latest commit of each pull request: first within a minute
of the link, then after 1, 2, 4 minutes and so on up to every hour. Once every status is final it keeps
reading every hour until the 24 hours are over. The 24 hours count from the link, not from the commit date.

Gitea also sends statuses by webhook. Both paths feed the same result, and the latest status of each context
wins. A commit the forge no longer knows is not read again. When the forge refuses the token or does
not answer, Kanop leaves that connection alone for a growing delay and logs a warning.

The `KANOP_SCM_CI_POLL_*` settings change the window, the pace and the limits of this reading, or turn it off.
