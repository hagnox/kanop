# Kanop site

Product website and documentation of Kanop, published at https://kanop.hagnox.co. It is an Astro site with the
Starlight docs theme, built to static files. English pages live under `src/content/docs/en/`, French pages under
`src/content/docs/fr/` with the same file names; `/` redirects to `/en/`. The site is not part of the Maven build.

From `site/`, install the dependencies and start the development server.

```bash
npm ci
npm run dev
```

Open http://localhost:4321/en/ and http://localhost:4321/fr/ to check both versions as you edit.
Stop the server with `Ctrl+C`. To check the static site in `dist/`, run these commands from the same directory
and open the local URL printed by the preview server.

```bash
npm run build
npm run preview
```

## Writing pages

- `src/content/docs/`: pages, one Markdown file per page. Add a page in both locales, and add its slug to the
  sidebar in `astro.config.mjs`. Write it by [WRITING.md](WRITING.md): the writing rules and the French glossary.
  Keep pages in `.md`: the screenshot and MCP plugins below only process Markdown, so `.mdx` is kept for the
  landing page (`index.mdx`).
- `src/assets/screenshots/<lang>/light/` and `<lang>/dark/`: each screenshot once per theme, with the same name.
  Pages use the light one (`![alt](../../../../assets/screenshots/en/light/board.png)`);
  `plugins/theme-screenshots.mjs` adds the dark one and shows the image of the reader's theme. A screenshot
  without its dark file fails the build. `frontend/e2e/docs-screenshots.spec.ts` regenerates both, against the
  built jar: `KANOP_DOCS_SHOTS=1 npx playwright test e2e/docs-screenshots.spec.ts` in `frontend/`.

## Build plugins

`astro.config.mjs` runs five Markdown plugins from `plugins/`:

- `theme-screenshots.mjs`: the light and dark screenshot pairs described above.
- `mcp-tools.mjs`: fills `{{mcp.tools}}`, `{{mcp.destructive}}` and the tool tables of the MCP pages from
  `backend/src/test/resources/mcp-tools.json`, and fails the build when a table names a tool that does not exist
  or misses one. The backend suite keeps that file equal to the server's real tool list; after adding, renaming or
  removing a tool, regenerate it in `backend/` with
  `mvn test -Dcucumber.filter.tags=@mcp-catalogue -Dkanop.mcp.catalogue.update=true`, then update the pages.
- `base-links.mjs`: puts the base path of the build (see Versions below) in front of links such as `/en/api/rest/`.
  Components do the same with `withBase` from `src/components/base.ts`.
- `tables.mjs` and `inline-code.mjs`: stack wide tables and control where code wraps, so tables stay readable on
  a phone. Their styles are in `src/styles/custom.css`.

Because of `mcp-tools.mjs`, the site builds only inside the full repository, not from `site/` alone.

## Other files

- `astro.config.mjs`: title, locales, sidebar, the root redirect and the plugins.
- `src/components/`: Starlight overrides (`Header.astro`, `Sidebar.astro`, `Hero.astro`), the section tabs
  (`SiteTabs.astro`, `site-nav.ts`), the version select (`VersionSelect.astro`) and the blocks of the landing page.
- `src/assets/kanop-mark-light.svg`, `kanop-mark-dark.svg`: the Kanop mark of the header, per theme;
  `public/favicon.svg` is the mark on a white tile.
- `src/styles/custom.css`: accent colours, the landing page fact tiles and the table layouts.

## Versions

The published site holds the documentation of several Kanop versions: the latest release at the root, each older
minor release under `/X.Y/` (its latest patch), and main under `/next/`. Only tags from `v0.17.0` count; older tags
were built for another host. The version select, at the top of the sidebar (in the header on the home page), reads
`/versions.json` at the root, so pages of an old version also list the newer ones. A page missing from the chosen
version opens that version's home page. Without that file, as with `npm run dev`, the select is hidden.

Kanop instances link to `/X.Y/` of their own minor version. When the site has no folder for it, nginx redirects
to the same page at the root for a released minor (the latest release, or one from before `v0.17.0`) and under
`/next/` for a newer one. `scripts/site-versions.sh` writes that map (`versions.map`) from the tags.

`KANOP_SITE_BASE` sets the path a build is served under, `/` by default. Pages built under another path are marked
`noindex`. To check a build under a path, from `site/`:

```bash
KANOP_SITE_BASE=/next/ npm run build
```

In Git Bash, prefix the command with `MSYS_NO_PATHCONV=1`, otherwise `/next/` is turned into a Windows path.

## Deploy

`scripts/site-versions.sh` takes the sources of every version from git into `target/site-versions`, and
`docker/site.Dockerfile` builds each of them and serves the result with nginx. Run both from the repository root:

```bash
git fetch --tags
scripts/site-versions.sh
docker compose -f docker/compose.site.yml up -d --build
```

`--next <ref>` builds another ref than `HEAD` under `/next/`. The container listens on `127.0.0.1:8082`
(`KANOP_SITE_PORT` to change it).
