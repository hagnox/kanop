// SPDX-License-Identifier: AGPL-3.0-only
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { ColorSpectrum } from './color-spectrum';

@Component({
  imports: [ColorSpectrum],
  template: `<kn-color-spectrum [(value)]="value" testId="kn-test" />`,
})
class Host {
  readonly value = signal('#ff0000');
}

describe('ColorSpectrum', () => {
  let fixture: ComponentFixture<Host>;
  const el = <T extends HTMLElement>(testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`)!;
  const area = () => el('kn-test-area');
  const hue = () => el<HTMLInputElement>('kn-test-hue');
  const value = () => fixture.componentInstance.value;

  const placeArea = () =>
    vi.spyOn(area(), 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 20, 200, 100));
  const key = async (name: string, shiftKey = false) => {
    area().dispatchEvent(new KeyboardEvent('keydown', { key: name, shiftKey, bubbles: true }));
    await fixture.whenStable();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        Host,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
  });

  it('is an accessible 2D slider and a hue slider placed on the colour', () => {
    expect(area().getAttribute('role')).toBe('slider');
    expect(area().tabIndex).toBe(0);
    expect(area().getAttribute('aria-label')).toBe('common.colorArea');
    expect(area().getAttribute('aria-valuetext')).toBe('common.colorAreaValue');
    expect(area().getAttribute('aria-valuenow')).toBe('100');
    expect(area().style.backgroundColor).toBe('rgb(255, 0, 0)');
    expect(hue().type).toBe('range');
    expect(hue().getAttribute('aria-label')).toBe('common.colorHue');
    expect(hue().value).toBe('0');
  });

  it('picks saturation and brightness where the pointer goes, while dragging', async () => {
    placeArea();
    area().dispatchEvent(new PointerEvent('pointerdown', { clientX: 210, clientY: 20, pointerId: 1 }));
    await fixture.whenStable();
    expect(value()()).toBe('#ff0000');
    expect(document.activeElement).toBe(area());

    area().hasPointerCapture = () => true;
    area().dispatchEvent(new PointerEvent('pointermove', { clientX: 110, clientY: 70, pointerId: 1 }));
    await fixture.whenStable();
    // Half saturation, half brightness of red.
    expect(value()()).toBe('#804040');

    area().hasPointerCapture = () => false;
    area().dispatchEvent(new PointerEvent('pointermove', { clientX: 10, clientY: 120, pointerId: 1 }));
    await fixture.whenStable();
    expect(value()()).toBe('#804040');
  });

  it('moves with the arrow keys, ten times faster with Shift, and stays in range', async () => {
    await key('ArrowLeft', true);
    expect(value()()).toBe('#ff1919');
    await key('ArrowDown');
    expect(value()()).toBe('#fc1919');
    await key('Home');
    expect(value()()).toBe('#fcfcfc');
    await key('ArrowLeft');
    expect(value()()).toBe('#fcfcfc');
    await key('Tab');
    expect(value()()).toBe('#fcfcfc');
  });

  it('changes the hue with the slider and keeps it through black', async () => {
    hue().value = '240';
    hue().dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(value()()).toBe('#0000ff');

    for (let i = 0; i < 10; i++) {
      await key('PageDown');
    }
    expect(value()()).toBe('#000000');
    await key('PageUp');
    expect(value()()).toBe('#00001a');
    expect(hue().value).toBe('240');
  });

  it('takes ten times bigger hue steps with Shift, like the area', async () => {
    const press = async (key: string, shiftKey = true) => {
      hue().dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true }));
      await fixture.whenStable();
    };
    await press('ArrowRight');
    expect(hue().value).toBe('36');
    await press('ArrowUp');
    expect(hue().value).toBe('72');
    await press('ArrowLeft');
    await press('ArrowDown');
    await press('ArrowDown');
    expect(hue().value).toBe('0');
    await press('ArrowRight', false);
    expect(hue().value).toBe('0');
  });

  it('keeps the hue through a typed grey, black or white', async () => {
    value().set('#3b82f6');
    await fixture.whenStable();
    for (const grey of ['#808080', '#000000', '#ffffff']) {
      value().set(grey);
      await fixture.whenStable();
      expect(hue().value).toBe('217');
      expect(area().style.backgroundColor).not.toBe('rgb(255, 0, 0)');
    }
  });

  it('shows no picked colour while there is none', async () => {
    const thumb = () => area().querySelector('.thumb')!;
    expect(thumb().classList).not.toContain('thumb_hidden');
    value().set('');
    await fixture.whenStable();
    expect(thumb().classList).toContain('thumb_hidden');
    expect(area().getAttribute('aria-valuetext')).toBe('common.noColorChosen');
    expect(area().hasAttribute('aria-valuenow')).toBe(false);
    expect(hue().getAttribute('aria-valuetext')).toBe('common.noColorChosen');
  });

  it('follows a code typed elsewhere and ignores a half-typed one', async () => {
    value().set('#3b82f6');
    await fixture.whenStable();
    expect(hue().value).toBe('217');
    expect(area().getAttribute('aria-valuenow')).toBe('76');

    value().set('#3b8');
    await fixture.whenStable();
    expect(hue().value).toBe('217');
  });
});
