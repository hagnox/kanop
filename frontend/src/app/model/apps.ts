// SPDX-License-Identifier: AGPL-3.0-only
import type { UserSummary } from './project';

/** Backend `ProjectAppDto`: an app of the catalogue as a project sees it. */
export interface ProjectApp {
  id: string;
  /** English name and description for API clients; the UI shows `apps.<id>.name` / `.description`. */
  name: string;
  description: string;
  /** Page of the documentation site below the language folder. */
  docsPath: string;
  /** Switched on in the project; null for a reader outside the project. */
  enabled: boolean | null;
  /** Enabled: the app acts. */
  active: boolean;
  updatedAt: string | null;
  updatedBy: UserSummary | null;
}

/** Backend `EnabledAppDto`, in `Project.apps`. */
export interface EnabledApp {
  id: string;
  active: boolean;
}

export const FORGE_AUTOMATION_APP = 'forge-automation';
export const ISSUE_SYNC_APP = 'issue-sync';
export const DOC_DIAGRAMS_APP = 'doc-diagrams';
export const DOC_CODE_LINKS_APP = 'doc-code-links';

const DOCS_LANGUAGES = ['en', 'fr'];

/** A page of the documentation configured on the server (`docsUrl`, pages under `/<lang>/`). */
export function docsUrl(base: string, path: string, lang: string): string {
  const language = DOCS_LANGUAGES.includes(lang) ? lang : 'en';
  return `${base}/${language}/${path}`;
}
