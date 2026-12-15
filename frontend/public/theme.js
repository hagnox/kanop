// SPDX-License-Identifier: AGPL-3.0-only
// Applies the stored or system dark theme before the application starts, so the first paint has its colours.
// A file rather than an inline script: the content security policy allows scripts from the origin only.
// The key follows core/instance-key.ts: suffixed with the base path, except at the root.
const basePath = (document.querySelector('base')?.getAttribute('href') ?? '/').replace(/\/+$/, '');
const theme = localStorage?.getItem(basePath ? `kn-theme@${basePath}` : 'kn-theme');
if (theme === 'true' || (!theme && matchMedia('(prefers-color-scheme: dark)').matches)) {
  document.body.setAttribute('tuiTheme', 'dark');
}
