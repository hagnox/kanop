// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton, TuiIcon, TuiLink } from '@taiga-ui/core';
import { TuiCardLarge, TuiForm } from '@taiga-ui/layout';
import { BrandPalette, BrandTheme, brandVariables } from '../../../core/branding/brand-palette';
import { logoFor } from '../../../core/branding/branding';
import { PROJECT_TABS } from '../../../core/project/project-tabs';
import { AppLogo } from '../../../shared/app-logo/app-logo';
import { LoginBrand } from '../../../shared/login-brand/login-brand';

const TABS = PROJECT_TABS.slice(0, 3);

const variables = (palette: BrandPalette | null, theme: BrandTheme) =>
  palette ? brandVariables(palette, theme) : {};

/**
 * The header bar, a page strip and the sign-in card in one theme, drawn with the palette being
 * edited. It sits outside the app's brand style sheet (`data-kn-brand-preview`): its light frame
 * starts again from Kanop's colours, and each themed element gets the palette inline.
 */
@Component({
  imports: [AppLogo, LoginBrand, TranslocoPipe, TuiButton, TuiCardLarge, TuiForm, TuiIcon, TuiLink],
  selector: 'kn-branding-preview',
  styleUrl: './branding-preview.scss',
  templateUrl: './branding-preview.html',
})
export class BrandingPreview {
  readonly theme = input.required<BrandTheme>();
  readonly name = input.required<string>();
  /** Null: Kanop's colours. */
  readonly palette = input<BrandPalette | null>(null);
  readonly logoDark = input<string | null>(null);
  readonly logoLight = input<string | null>(null);
  readonly message = input<string | null>(null);

  protected readonly tabs = TABS;
  protected readonly themeVariables = computed(() => variables(this.palette(), this.theme()));
  protected readonly barVariables = computed(() => variables(this.palette(), 'dark'));
  protected readonly cardLogo = computed(() =>
    logoFor(this.theme(), this.logoDark(), this.logoLight()),
  );
}
