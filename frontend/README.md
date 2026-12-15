# Frontend

The Kanop web UI: an Angular 22 single-page application built on Taiga UI 5, in English and French (Transloco, translations in `public/i18n/en.json` and `fr.json`), with light and dark themes. It calls the backend's REST API under `/api` and receives live updates from it through server-sent events. The production build is served by the backend from its jar, so there is no separate frontend server in production.

## How it is built

This folder is also the Maven module `kanop-frontend`, the first module of the root build. `frontend-maven-plugin` installs Node (`v26.13.0`) and npm (`12.2.1`, versions set in the root `pom.xml`) into `target/`, runs `npm ci`, then `npm run build:production` (`-DfrontBuildType=development` switches to `build:development`) and, in the test phase, `npm run test:ci` unless `-DskipTests` is set. The output of `dist/frontend/browser` is copied into the jar under `static/`; the backend depends on that jar, which is why `mvn test` in `backend/` needs one root `mvn install` first.

For daily work you can use your own Node and npm from this folder; the commands below are the scripts of `package.json`.

## Code layout

- `src/app/pages/<feature>/`: routed screens, loaded lazily, from `app.routes.ts` or from the feature's own `<feature>.routes.ts`.
- `src/app/shared/`: reusable presentational components (details panel, comment thread, confirm dialog...).
- `src/app/core/<area>/`: services, guards, interceptors and helpers by area (auth, events, i18n, theme, branding...).
- `src/app/model/`: TypeScript interfaces matching the backend DTOs.
- `src/app/app.config.ts` and `app.routes.ts`: providers (Taiga, Transloco, HTTP interceptors) and the top-level routes.

Components are standalone, use signals and run without zone.js. Elements that tests click or check carry a `data-testid="kn-<component>-<purpose>"` attribute, which the Playwright specs select on. Prettier (`.prettierrc`) is the only formatter; there is no linter.

New components, services, guards and pipes are generated with the Angular CLI from this folder:

```bash
npx ng generate component shared/component-name
```

## Development server

Follow the [manual setup](../README.md#manual-setup) to start the backend on port 8080.
In a second terminal, run the following command from `frontend/` after the Maven build.
If you used the [quick start](../README.md#quick-start), the dev server is already running.

```bash
npm start
```

The UI is on http://localhost:4200 and reloads on every change. `/api`, `/oauth2`, `/.well-known`, `/mcp` and `/actuator` are proxied to http://localhost:8080 (`proxy.conf.json`).

## Build

```bash
npm run build:production    # what Maven runs, output in dist/frontend/browser
npm run build:development
npm run watch               # development build, rebuilt on change
```

## Unit tests

Unit tests run with Vitest through the Angular CLI, in jsdom. `src/test-setup.ts` adds the browser APIs Taiga UI needs and jsdom lacks (`matchMedia`, element scrolling); a TestBed that renders Taiga components needs `provideTaiga()`.

```bash
npm test          # watch mode
npm run test:ci   # single run with coverage, as in the Maven build
```

## End-to-end tests

End-to-end tests use [Playwright](https://playwright.dev/), with the specs in `e2e/` and the shared helpers in `e2e/fixtures.ts`. They start the built backend jar (`backend/target/kanop-backend-*.jar`) on port 8181 with an in-memory database and a generated administrator password, so run `mvn install` from the repository root first. Install the browser once:

```bash
npx playwright install chromium
```

Then run:

```bash
npm run e2e
```

Use `npm run e2e:ui` for the Playwright UI. Traces and the HTML report go to `target/e2e/`. Set `KANOP_E2E_PORT` to use another port than 8181, for example when another run already uses it, and `KANOP_E2E_SERVER_TIMEOUT` (seconds, default 120) when the server starts slowly. From the backend module, `mvn install -Pe2e` installs Chromium and runs the suite after the backend build.

The servers, the browser and the dates the specs create all use one time zone, UTC by default (`KANOP_E2E_TIME_ZONE` to change it). Otherwise, near midnight, the server's own zone puts a sprint that a spec starts today on the day before or after: in Paris, every run between 00:00 and 01:00. To check a change against that hour, pick the zone where it is just past midnight, `Etc/GMT-<24 minus the UTC hour>` (`Etc/GMT-12` from 12:00 to 13:00 UTC).

Set `KANOP_E2E_BASE_PATH=/kanop` to run the suite against Kanop served under a sub-path (from PowerShell: Git Bash rewrites `/kanop` into a Windows path unless `MSYS_NO_PATHCONV=1` is set). Specs name pages and API paths relative to the base URL: a path that starts with `/` would drop the sub-path, so pass it through `app()` from `e2e/fixtures.ts`.

The branding specs run against a second server, started on the next port (`KANOP_E2E_BRANDED_PORT` to change it) with a generated branding folder, so that the first server keeps Kanop's own look for the other specs. If it does not start, for example because its port is taken, the whole run stops.

Some specs need outside services and are skipped unless you turn them on. Each spec file explains its setup in its header comment.

| Spec | Turn it on with | Needs |
| --- | --- | --- |
| `sso.spec.ts` | `KANOP_E2E_SSO=1`, `KANOP_KC_USER_PASSWORD` | the Keycloak test setup (`docker/compose.sso.yml`) and a Kanop started with `docker/keycloak/sso-test.yml` |
| `notifications.spec.ts` | `KANOP_E2E_MAIL=1` | Mailpit and a Kanop started with profile `mail` |
| `docs-drawio.spec.ts` | `KANOP_E2E_DRAWIO=1` | draw.io (`docker/compose.drawio.yml`), or `KANOP_E2E_DRAWIO_FAKE=1` for a stand-in |
| `cli.spec.ts` | `npm ci` in `cli/` | nothing else: it runs the CLI integration test against the e2e server |
| `docs-screenshots.spec.ts` | `KANOP_DOCS_SHOTS=1` | nothing else: it rewrites the screenshots of the site in `site/src/assets/screenshots/` |

To run one file, pass its name: `KANOP_E2E_MAIL=1 npm run e2e -- notifications`.
