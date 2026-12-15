# Contributing to Kanop

Bug reports, fixes, documentation changes and new features are welcome. For a large change, such as a new feature
or a change to the data model, open an issue on [hagnox/kanop](https://github.com/hagnox/kanop/issues) first so we
can agree on the approach before you write the code.

Security vulnerabilities are not reported in issues: see [SECURITY.md](SECURITY.md).

## Build and test

You need JDK 25, Maven, Node.js 26 with npm, and Docker for PostgreSQL. The [README](README.md#build) gives the
details and how to run Kanop locally.

From the repository root, build everything and run both test suites:

```bash
mvn clean install
```

The backend has more than two thousand Cucumber scenarios, so this takes a while. While you work on one part, run
only its tests:

| Part | Directory | Command |
| --- | --- | --- |
| Backend (Cucumber on H2) | `backend/` | `mvn test`, after one root `mvn install` |
| Frontend (Vitest) | `frontend/` | `npm test` (watch) or `npm run test:ci` |
| End to end (Playwright) | `frontend/` | `npm run e2e`, after building the backend jar |
| Command line client | `cli/` | `npm test` |
| Documentation site | `site/` | `npm run build` |

Run `npm ci` once in `frontend/`, `cli/` and `site/` before their commands. The end-to-end tests need Chromium:
`npx playwright install chromium` in `frontend/`.

## Code style

- Follow the style of the code around your change: Spring layering in the backend (controller, service,
  repository, DTOs at the boundary), standalone components, signals and Taiga UI in the frontend.
- Format frontend files with Prettier, using the project's configuration (`frontend/.prettierrc`): run
  `npx prettier --write <files>` in `frontend/`. There is no formatter or linter for the backend.
- Add or update tests with the change: a Cucumber scenario for backend behavior, a Vitest spec for frontend logic.
- Update the documentation in `site/` in English and French when a change is visible to users. `site/WRITING.md`
  is the editorial guide.
- Never commit secrets, real credentials or personal data, even in tests.

## Commits

Write a short subject in the imperative mood, under about 70 characters, with no trailing period: "Show the
remaining time on the task board", "Fix the burndown when a sprint has no tasks". Add a body when the reason for
the change is not obvious from the diff. Keep unrelated changes in separate commits.

## Pull requests

1. Fork [hagnox/kanop](https://github.com/hagnox/kanop) and create a branch from `main`.
2. Make your change, with its tests, and check that `mvn clean install` passes.
3. Open a pull request against `main`. Say what changes for the user or the code and why, and how you tested it.
   Link the issue it addresses, if any.
4. On your first pull request, sign the contributor license agreement (below).

A maintainer reviews the pull request and may ask for changes. Push them to the same branch. Accepted changes ship
in the next release.

## Contributor license agreement

Every contributor signs the [contributor license agreement](CLA.md) once, before their first pull request can be
merged. You keep the copyright on your work, and Hagnox, the maintainer of Kanop, gets the right to distribute it,
including under other licenses than the AGPL-3.0. A bot comments on your first pull request and its check fails
until you sign. To sign, post this sentence as a comment on the pull request:

```text
I have read the CLA Document and I hereby sign the CLA
```

If you contribute as part of your job, your employer must approve the agreement first, or sign the entity
agreement: [CLA.md](CLA.md#how-to-sign) explains how.

## License

Kanop is licensed under the AGPL-3.0. By contributing, you agree that your contribution is distributed under that
license and, as the contributor license agreement allows, under other licenses.
