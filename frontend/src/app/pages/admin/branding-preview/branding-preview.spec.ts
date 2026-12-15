// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { byTestId } from '../../../core/admin/testing';
import { brandStylesheet, derivePalette } from '../../../core/branding/brand-palette';
import { BrandingPreview } from './branding-preview';

describe('BrandingPreview', () => {
  let fixture: ComponentFixture<BrandingPreview>;
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);

  async function render(theme: 'light' | 'dark', inputs: Record<string, unknown> = {}) {
    fixture = TestBed.createComponent(BrandingPreview);
    fixture.componentRef.setInput('theme', theme);
    fixture.componentRef.setInput('name', 'Acme');
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        BrandingPreview,
        TranslocoTestingModule.forRoot({
          langs: { en: { login: { subtitle: 'Welcome back to {{ name }}' } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
  });

  it('draws Kanop colours without a palette, outside the app brand style sheet', async () => {
    await render('dark');
    const surface = el('kn-branding-preview-dark')!;
    expect(surface.getAttribute('tuiTheme')).toBe('dark');
    expect(surface.getAttribute('style') ?? '').not.toContain('--kn-accent');
    expect(surface.getAttribute('role')).toBe('img');
    const frame = surface.parentElement!;
    expect(frame.hasAttribute('data-kn-brand-preview')).toBe(true);
    expect(frame.getAttribute('tuiTheme')).toBe('light');
    expect(brandStylesheet(derivePalette('#1a237e')!)).toContain(
      ':not([data-kn-brand-preview], [data-kn-brand-preview] *)',
    );
  });

  it('applies the palette of its theme inline, the dark one on the header bar', async () => {
    const palette = derivePalette('#ffcc00')!;
    await render('light', { palette });
    const surface = el('kn-branding-preview-light')!;
    expect(surface.style.getPropertyValue('--tui-background-accent-1')).toBe('#ffcc00');
    expect(surface.style.getPropertyValue('--kn-accent-text')).toBe(palette.textOnLight.color);
    const bar = el('kn-branding-preview-light-bar')!;
    expect(bar.getAttribute('tuiTheme')).toBe('dark');
    expect(bar.style.getPropertyValue('--kn-accent-text')).toBe(palette.textOnDark.color);
  });

  it('shows the dark logo in the bar and the logo of its theme on the card', async () => {
    await render('light', { logoDark: '/dark.svg', logoLight: '/light.svg', message: 'Hi' });
    const images = () =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll('img')].map((img) =>
        img.getAttribute('src'),
      );
    expect(images()).toEqual(['./dark.svg', './light.svg']);
    expect(el('kn-login-brand-welcome')?.textContent?.trim()).toBe('Welcome back to Acme');
    expect(el('kn-login-brand-message')?.textContent).toBe('Hi');

    await render('dark', { logoDark: '/dark.svg', logoLight: '/light.svg' });
    expect(images()).toEqual(['./dark.svg', './dark.svg']);
  });

  it('keeps its sample controls out of the tab order', async () => {
    await render('light');
    const content = el('kn-branding-preview-light')!.firstElementChild!;
    expect(content.hasAttribute('inert')).toBe(true);
    expect(content.querySelectorAll('button').length).toBeGreaterThan(0);
  });
});
