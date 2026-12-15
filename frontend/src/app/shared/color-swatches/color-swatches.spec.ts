// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { TAG_PALETTE } from '../../core/color/tag-palette';
import { ColorSwatches } from './color-swatches';

describe('ColorSwatches', () => {
  let fixture: ComponentFixture<ColorSwatches>;
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ColorSwatches,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(ColorSwatches);
    fixture.componentRef.setInput('palette', TAG_PALETTE);
    fixture.componentRef.setInput('selected', '#297afc');
    fixture.componentRef.setInput('testId', 'kn-test');
    fixture.componentRef.setInput('labelledBy', 'kn-test-label');
    await fixture.whenStable();
  });

  it('checks the selected colour and emits a picked one', async () => {
    const picked = vi.fn();
    fixture.componentInstance.picked.subscribe(picked);
    await fixture.whenStable();
    expect(query<HTMLInputElement>('kn-test-swatch-blue')!.checked).toBe(true);
    query<HTMLInputElement>('kn-test-swatch-red')!.click();
    expect(picked).toHaveBeenCalledWith('#ff3e33');
  });

  it('makes the swatches one radio group, so Tab stops on it once', () => {
    const names = new Set(
      Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>('input'),
        (input) => input.name,
      ),
    );
    expect(names.size).toBe(1);
    expect([...names][0]).toMatch(/^kn-color-swatches-/);
  });
});
