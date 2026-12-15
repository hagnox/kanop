// SPDX-License-Identifier: AGPL-3.0-only
import { Provider, Sanitizer, SecurityContext, Service, inject } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

const ENTITIES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Every `[innerHTML]` binding goes through the `Sanitizer`. Taiga renders a string dialog label,
 * hint (including the text `tuiHintOverflow` copies from the element), notification, `tui-error`,
 * push and toast that way, so a name typed by a user would become markup there. A plain string in
 * the HTML context is shown as text instead; HTML that must be rendered (the Markdown view, already
 * cleaned by DOMPurify) is passed as `bypassSecurityTrustHtml`. Every other context keeps Angular's
 * own sanitizing.
 */
@Service()
export class TextSanitizer extends Sanitizer {
  private readonly dom = inject(DomSanitizer);

  sanitize(context: SecurityContext, value: unknown): string | null {
    if (context === SecurityContext.HTML && typeof value === 'string') {
      return value.replace(/[&<>"']/g, (char) => ENTITIES[char]);
    }
    return this.dom.sanitize(context, value as string | null);
  }
}

export function provideTextSanitizer(): Provider {
  return { provide: Sanitizer, useExisting: TextSanitizer };
}
