// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input, linkedSignal } from '@angular/core';
import { appUrl } from '../../core/app-url';

/**
 * The application mark: an image when a logo URL is given (an organization brand), else the Kanop
 * mark; an image that fails to load falls back to the Kanop mark. Decorative: the link around it
 * carries the accessible name.
 */
@Component({
  imports: [],
  selector: 'kn-app-logo',
  host: { '[attr.data-size]': 'size()' },
  styleUrl: './app-logo.scss',
  templateUrl: './app-logo.html',
})
export class AppLogo {
  readonly src = input<string | null>(null);
  /** `m` in the header bar, `l` on the login card. */
  readonly size = input<'m' | 'l'>('m');
  protected readonly url = computed(() => {
    const src = this.src();
    return src ? appUrl(src) : null;
  });
  /** Reset for every new `src`. */
  protected readonly failed = linkedSignal({ source: this.src, computation: () => false });
}
