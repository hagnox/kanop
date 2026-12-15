// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The name of something every page of the origin shares (a storage key, a broadcast channel, a Web Lock) for
 * this Kanop instance. Two instances on one host under different base paths (`KANOP_BASE_PATH`) would otherwise
 * read each other's preferences and relay each other's events. At the root the name is kept as it is, so the
 * values stored before base paths existed stay. `public/theme.js` repeats this rule for the theme key: it runs
 * before the application and cannot import it.
 */
export function instanceKey(name: string, document: Document = globalThis.document): string {
  const href = document?.querySelector('base')?.getAttribute('href') ?? '/';
  const basePath = href.replace(/\/+$/, '');
  return basePath ? `${name}@${basePath}` : name;
}
