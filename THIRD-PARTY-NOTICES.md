# Third-party notices

Kanop bundles the libraries below. Each one keeps its own licence; the production frontend build writes the full licence texts of every package in the bundle to `frontend/dist/frontend/3rdpartylicenses.txt`.

Only libraries under permissive licences are accepted. This file lists the libraries whose licence needed a choice or a check when they were added.

## Project documentation pages

| Library | Version | Licence | Used for |
|---|---|---|---|
| [markdown-it](https://github.com/markdown-it/markdown-it) | 14.3.3 | MIT | rendering Markdown pages in the browser |
| [@types/markdown-it](https://github.com/DefinitelyTyped/DefinitelyTyped) | 14.2.0 | MIT | type definitions, build only |
| [DOMPurify](https://github.com/cure53/DOMPurify) | 3.5.0 | MPL-2.0 OR Apache-2.0, used under Apache-2.0 | sanitising rendered HTML and SVG |
| [Mermaid](https://github.com/mermaid-js/mermaid) | 11.17.2 | MIT | diagrams in pages |
| [java-diff-utils](https://github.com/java-diff-utils/java-diff-utils) | 4.18 | Apache-2.0 | comparing page versions on the server |

Notes:

- DOMPurify is dual-licensed; Kanop uses it under the Apache License 2.0.
- java-diff-utils declares no licence in its POM; its repository is licensed under Apache-2.0.
- Mermaid stays on 11.x: Mermaid 12 depends on `elkjs`, licensed EPL-2.0 OR GPL-3.0-or-later. Mermaid 11 keeps ELK in the separate `@mermaid-js/layout-elk` package, which Kanop does not install.
- Packages pulled in by Mermaid, markdown-it and DOMPurify are under MIT, ISC, BSD-2-Clause, BSD-3-Clause, Apache-2.0 or Unlicense. `khroma` has no licence field on npm; its repository is licensed under MIT.
