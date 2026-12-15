---
title: Mail
description: Send account and story notification emails through an SMTP server.
---

Kanop sends mail through an SMTP relay that you configure. Until `spring.mail.host` is set, nothing goes out:
no password reset, no account activation, no story notification. With a relay, Kanop sends:

- password reset links, requested from the login page;
- activation links for self-registered accounts, which stay inactive until the link is followed, and a notice
  to the owner of an address someone tried to register again, see
  [Registration](/en/administration/configuration/#registration);
- when users change their email, a link to the new address, which applies only once it is followed, and a
  notice to the current address;
- a notice to the previous address whenever the email of an account changes, so that its owner learns of a
  change made by someone else;
- notifications to the followers of a story when it is commented, a comment is edited, or the story changes
  state. They are grouped per operation and written in each user's language, and users turn them off in
  **Settings → Notifications**. See [Notifications](/en/user-guide/notifications/);
- [invitations](/en/user-guide/projects-and-roles/#invitations) to a project or a team, with the link to
  create an account or take the role, in the language of the person who invites;
- to the other active administrators, a notice each time someone is given or loses the administrator right,
  with who did it and when, so that a grant made with a stolen session does not go unnoticed.

The sender is `KANOP_MAIL_FROM` (`kanop@localhost` by default), with the product name as display name: Kanop,
unless the instance has its own [branding](/en/administration/branding/#emails). The subject starts with
`[<product name>]`, the signature gives the product name and `KANOP_PUBLIC_URL`, and the links in the mails are
built from `KANOP_PUBLIC_URL`.

## Try it with Mailpit

The profile `mail` is for development only: it sends to Mailpit on `localhost:1025`, without encryption or
authentication. Start Mailpit, then run Kanop with that profile, here from the release archive:

```bash
docker run -d --name mailpit -p 127.0.0.1:8025:8025 -p 127.0.0.1:1025:1025 axllent/mailpit:v1.33.0
SPRING_PROFILES_ACTIVE=mail bin/kanop
```

The messages are at http://localhost:8025.

## Your mail relay

In production, set the standard Spring Boot `spring.mail.*` properties; the profile `mail` is not needed. Use
the submission port with authentication, and require STARTTLS: the password then never travels in clear, and
Kanop refuses a relay that does not offer it:

```bash
export KANOP_MAIL_FROM=kanop@example.org
export SPRING_MAIL_HOST=smtp.example.org
export SPRING_MAIL_PORT=587
export SPRING_MAIL_USERNAME=kanop@example.org
export SPRING_MAIL_PASSWORD=...
bin/kanop \
  --spring.mail.properties.mail.smtp.auth=true \
  --spring.mail.properties.mail.smtp.starttls.enable=true \
  --spring.mail.properties.mail.smtp.starttls.required=true \
  --spring.mail.properties.mail.smtp.ssl.checkserveridentity=true
```

For a relay that uses TLS from the first byte, on port 465, set `SPRING_MAIL_PORT=465` and
`--spring.mail.properties.mail.smtp.ssl.enable=true` instead of the two `starttls` properties.

With the Docker image, pass the `--spring.mail.*` arguments after the image name, see
[Docker image](/en/administration/deployment/#docker-image), or write them as variables in the environment
file, as in the [production checklist](/en/administration/production-checklist/#minimum-configuration).

To check the relay, request a password reset for your own account from the login page. The health endpoint
does not test the mail connection, so `/actuator/health` stays `UP` when the relay is unreachable.
