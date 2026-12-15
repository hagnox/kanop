// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiHintHover, provideTaiga } from '@taiga-ui/core';
import { DisplayModeSwitch } from './display-mode-switch';

describe('DisplayModeSwitch', () => {
  afterEach(() => vi.restoreAllMocks());

  it('marks the current mode pressed and switches on click', async () => {
    await TestBed.configureTestingModule({
      imports: [
        DisplayModeSwitch,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    const fixture = TestBed.createComponent(DisplayModeSwitch);
    fixture.componentRef.setInput('modes', ['list', 'grid']);
    fixture.componentRef.setInput('mode', 'grid');
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const button = (mode: string) =>
      host.querySelector<HTMLButtonElement>(`[data-testid="kn-display-mode-${mode}"]`)!;
    expect(button('grid').getAttribute('aria-pressed')).toBe('true');
    expect(button('list').getAttribute('aria-pressed')).toBe('false');
    const close = vi.spyOn(TuiHintHover.prototype, 'close');
    button('list').click();
    await fixture.whenStable();
    expect(button('list').getAttribute('aria-pressed')).toBe('true');
    // The pointer is still over the button: its hint closes instead of covering the page.
    expect(close).toHaveBeenCalled();
  });
});
