// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { OwnColorMark } from './own-color-mark';

describe('OwnColorMark', () => {
  let fixture: ComponentFixture<OwnColorMark>;

  const mark = (): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector('[data-testid="kn-own-color-mark"]');

  async function render(color: string | null) {
    await TestBed.configureTestingModule({
      imports: [
        OwnColorMark,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              common: {
                ownColor: 'Color: {{ name }}',
                customColor: 'Custom color {{ value }}',
                colorNames: { green: 'Green' },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(OwnColorMark);
    fixture.componentRef.setInput('color', color);
    await fixture.whenStable();
  }

  it('shows a palette colour as a named square', async () => {
    await render('#22c55e');
    expect(mark()?.style.background).toBe('rgb(34, 197, 94)');
    expect(mark()?.getAttribute('role')).toBe('img');
    expect(mark()?.getAttribute('aria-label')).toBe('Color: Green');
  });

  it('names a colour outside the palette by its value', async () => {
    await render('#123456');
    expect(mark()?.getAttribute('aria-label')).toBe('Custom color #123456');
  });

  it('keeps its room empty without a colour', async () => {
    await render(null);
    expect(mark()).toBeNull();
  });
});
