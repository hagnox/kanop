// SPDX-License-Identifier: AGPL-3.0-only
import { PortfolioProject } from '../../model/portfolio';

/** "Webshop (WEB), Mobile app (MOB) and Portal (PRT)" in the language's own list form. */
export function projectList(projects: readonly PortfolioProject[], lang: string): string {
  return new Intl.ListFormat(lang, { type: 'conjunction' }).format(
    projects.map((project) => `${project.name} (${project.pkey})`),
  );
}
