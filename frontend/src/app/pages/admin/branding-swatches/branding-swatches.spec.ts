// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { byTestId } from '../../../core/admin/testing';
import { derivePalette } from '../../../core/branding/brand-palette';
import { BrandingSwatches, swatchesOf } from './branding-swatches';

describe('BrandingSwatches', () => {
  let fixture: ComponentFixture<BrandingSwatches>;
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);
  const text = (testId: string) => el(testId)?.textContent?.trim() ?? '';

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        BrandingSwatches,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              admin: {
                branding: {
                  swatches: {
                    ratio: '{{ ratio }}:1, {{ target }}:1 needed',
                    adjustedBadge: 'Adjusted',
                    keptBadge: 'As chosen',
                  },
                },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(BrandingSwatches);
  });

  it('explains that Kanop colours apply without a brand colour', async () => {
    await fixture.whenStable();
    expect(text('kn-branding-swatches-none')).toBe('admin.branding.swatches.none');
    expect(el('kn-branding-swatches')).toBeNull();
  });

  it('lists the accent, both text variants and the underline with their ratios', async () => {
    const palette = derivePalette('#1a237e')!;
    fixture.componentRef.setInput('palette', palette);
    await fixture.whenStable();
    const ids = [...el('kn-branding-swatches')!.querySelectorAll('li')].map((li) =>
      li.getAttribute('data-testid'),
    );
    expect(ids).toEqual([
      'kn-branding-swatch-accent',
      'kn-branding-swatch-textOnLight',
      'kn-branding-swatch-textOnDark',
      'kn-branding-swatch-lineOnDark',
    ]);
    expect(text('kn-branding-swatch-accent-note')).toBe('admin.branding.swatches.accent.white');
    expect(text('kn-branding-swatch-accent-color')).toBe('#1a237e');
    expect(el('kn-branding-swatch-accent-state')).toBeNull();
    expect(text('kn-branding-swatch-textOnLight-state')).toBe('As chosen');
    expect(text('kn-branding-swatch-textOnLight-note')).toBe('admin.branding.swatches.kept');
    expect(text('kn-branding-swatch-textOnDark-state')).toBe('Adjusted');
    expect(text('kn-branding-swatch-textOnDark-note')).toBe(
      'admin.branding.swatches.textOnDark.adjusted',
    );
    expect(text('kn-branding-swatch-textOnDark-color')).toBe(palette.textOnDark.color);
    expect(text('kn-branding-swatch-lineOnDark-ratio')).toMatch(/^3(\.\d+)?:1, 3:1 needed$/);
  });

  it('rounds ratios down so one under the target never reads as reaching it', () => {
    const palette = derivePalette('#526ed3')!;
    const swatches = swatchesOf({
      ...palette,
      textOnLight: { color: '#000000', ratio: 4.4999, adjusted: false },
    });
    expect(swatches[1].ratio).toBe(4.49);
    expect(swatches[0]).toMatchObject({
      color: '#526ed3',
      background: '#526ed3',
      foreground: '#ffffff',
      target: 4.5,
    });
    expect(swatches[3]).toMatchObject({ line: true, background: '#292929', target: 3 });
  });
});
