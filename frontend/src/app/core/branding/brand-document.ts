// SPDX-License-Identifier: AGPL-3.0-only
import { appUrl } from '../app-url';
import { BrandPalette, brandStylesheet } from './brand-palette';

const STYLE_ID = 'kn-brand-palette';

/** Puts the palette's style sheet in the document head, or removes it for the Kanop colours. */
export function applyPalette(document: Document, palette: BrandPalette | null): void {
  const current = document.getElementById(STYLE_ID);
  if (!palette) {
    current?.remove();
    return;
  }
  const style = current ?? document.head.appendChild(document.createElement('style'));
  style.id = STYLE_ID;
  style.textContent = brandStylesheet(palette);
}

/**
 * Points the page icon at the brand favicon (always a PNG), or back at the icon of `index.html`,
 * which is remembered on the link the first time.
 */
export function applyFavicon(document: Document, url: string | null): void {
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    return;
  }
  link.dataset['knDefaultHref'] ??= link.getAttribute('href') ?? '';
  link.dataset['knDefaultType'] ??= link.getAttribute('type') ?? '';
  link.setAttribute('href', url === null ? link.dataset['knDefaultHref'] : appUrl(url));
  link.setAttribute('type', url ? 'image/png' : link.dataset['knDefaultType']);
}
