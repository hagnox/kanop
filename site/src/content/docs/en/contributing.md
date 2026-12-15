---
title: Contributing
description: How to report a bug or a vulnerability, propose a change to Kanop and sign the contributor license agreement.
---

Kanop's source code is on GitHub at [hagnox/kanop](https://github.com/hagnox/kanop), under the AGPL-3.0. Issues
and pull requests are open to everyone.

## Report a bug or suggest a feature

Open an [issue](https://github.com/hagnox/kanop/issues) with the Kanop version, what you did, what you expected
and what happened. For a large change, open an issue before writing code, so the approach can be agreed first.

## Report a vulnerability

Never report a vulnerability in a public issue. Use GitHub private vulnerability reporting on
[hagnox/kanop](https://github.com/hagnox/kanop/security/advisories/new): only you and the maintainers see the
report. [SECURITY.md](https://github.com/hagnox/kanop/blob/main/SECURITY.md) says what to include, which versions
receive fixes and what happens after the report.

## Propose a change

[CONTRIBUTING.md](https://github.com/hagnox/kanop/blob/main/CONTRIBUTING.md) explains how to build Kanop, run the
backend, frontend, end-to-end and site tests, format the code and write commit messages. In short:

1. Fork the repository and create a branch from `main`.
2. Make the change with its tests and its documentation in English and French.
3. Check that `mvn clean install` passes at the repository root.
4. Open a pull request against `main` and say what changes and how you tested it.

## Contributor license agreement

Before your first pull request is merged, you sign the
[contributor license agreement](https://github.com/hagnox/kanop/blob/main/CLA.md) once. A bot comments on the pull
request, and you sign by posting the sentence it gives as a comment. You keep the copyright on your work; the agreement lets Hagnox, the maintainer of
Kanop, distribute it, including under other licenses than the AGPL-3.0. If you contribute as part of your job,
your employer approves the agreement first or signs the entity agreement, as the CLA explains.
