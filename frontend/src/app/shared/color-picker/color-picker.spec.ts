// SPDX-License-Identifier: AGPL-3.0-only
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { mountPortals, settlePortals } from '../../core/testing-root';
import { TAG_PALETTE } from '../../core/color/tag-palette';
import { PaletteColor } from '../../model/palette-color';
import { ColorPicker, optionalColorControl } from './color-picker';
import { OWN_PALETTE } from '../../core/color/color-palette';

@Component({
  imports: [ColorPicker],
  template: `<kn-color-picker
    [control]="control"
    [optional]="optional()"
    [palette]="palette()"
    [allowOther]="allowOther()"
    label="Color"
    testId="kn-test-color"
  />`,
})
class Host {
  readonly control = optionalColorControl('#3b82f6');
  readonly optional = signal(false);
  readonly palette = signal<readonly PaletteColor[]>(OWN_PALETTE);
  readonly allowOther = signal(true);
}

describe('ColorPicker', () => {
  let fixture: ComponentFixture<Host>;
  // The dropdown is rendered in the Taiga root, outside the host.
  const el = <T extends HTMLElement>(testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`) ??
    document.querySelector<T>(`[data-testid="${testId}"]`);
  const host = () => fixture.componentInstance;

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

  it('offers the palette as named radios, with no hex code field in sight', () => {
    const blue = el<HTMLInputElement>('kn-test-color-swatch-blue')!;
    expect(blue.type).toBe('radio');
    expect(blue.checked).toBe(true);
    expect(blue.getAttribute('aria-label')).toBe('common.colorNames.blue');
    expect(el('kn-test-color-input')).toBeNull();
    expect(el('kn-test-color-swatch-none')).toBeNull();
    const label = el('kn-test-color')!.querySelector('.label')!;
    expect(label.textContent).toContain('*');
    const group = el('kn-test-color-palette')!;
    expect(group.getAttribute('aria-labelledby')).toBe(label.id);
    expect(group.getAttribute('aria-required')).toBe('true');
    expect(el('kn-test-color-error')).toBeNull();
  });

  it('picks a swatch into the control and marks it dirty', async () => {
    el<HTMLInputElement>('kn-test-color-swatch-red')!.click();
    await fixture.whenStable();
    expect(host().control.value).toBe('#ef4444');
    expect(host().control.dirty).toBe(true);
  });

  it('offers None when the colour is optional', async () => {
    host().optional.set(true);
    await fixture.whenStable();
    el<HTMLInputElement>('kn-test-color-swatch-none')!.click();
    await fixture.whenStable();
    expect(host().control.value).toBe('');
    expect(el('kn-test-color')!.querySelector('.label')!.textContent).not.toContain('*');
  });

  it('types a hex code only inside the Other colour dropdown', async () => {
    mountPortals();
    const other = el<HTMLButtonElement>('kn-test-color-other')!;
    expect(other.getAttribute('aria-label')).toBe('common.otherColor');
    other.click();
    await fixture.whenStable();
    await settlePortals();
    const input = el<HTMLInputElement>('kn-test-color-input')!;
    expect(input.value.toLowerCase()).toBe('#3b82f6');
    // Taiga moves the focus after a timer or an animation frame, not synchronously.
    await vi.waitFor(() => expect(document.activeElement).toBe(input));
    expect(other.getAttribute('aria-haspopup')).toBe('dialog');
    input.value = '#123456';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(host().control.value).toBe('#123456');
    expect(other.getAttribute('aria-label')).toBe('common.otherColorCurrent');
    expect(el<HTMLInputElement>('kn-test-color-swatch-blue')!.checked).toBe(false);
  });

  it('keeps the visual picker and the code in step both ways', async () => {
    mountPortals();
    el<HTMLButtonElement>('kn-test-color-other')!.click();
    await fixture.whenStable();
    await settlePortals();
    const input = el<HTMLInputElement>('kn-test-color-input')!;
    const hue = el<HTMLInputElement>('kn-test-color-hue')!;
    expect(hue.value).toBe('217');

    hue.value = '0';
    hue.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(input.value.toLowerCase()).toBe('#f63b3b');
    expect(host().control.value).toBe('#f63b3b');
    expect(host().control.dirty).toBe(true);

    input.value = '#00ff00';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(hue.value).toBe('120');
    expect(el('kn-test-color-area')!.getAttribute('aria-valuenow')).toBe('100');
  });

  it('keeps a half-typed code out of the control', async () => {
    mountPortals();
    el<HTMLButtonElement>('kn-test-color-other')!.click();
    await fixture.whenStable();
    await settlePortals();
    const input = el<HTMLInputElement>('kn-test-color-input')!;
    input.value = '#12';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(host().control.value).toBe('#3b82f6');
  });

  it('shows a colour set elsewhere outside the palette on the Other colour button', async () => {
    host().control.setValue('#abcdef');
    await fixture.whenStable();
    expect(el('kn-test-color-other-chip')!.style.background).toBe('rgb(171, 205, 239)');
    expect(el('kn-test-color-other')!.getAttribute('aria-label')).toBe('common.otherColorCurrent');
  });

  it('offers no Other colour where only the palette is accepted', async () => {
    host().palette.set(TAG_PALETTE);
    host().allowOther.set(false);
    await fixture.whenStable();
    expect(el('kn-test-color-other')).toBeNull();
    expect(el('kn-test-color-swatch-yellow')).toBeTruthy();
  });

  it('disables every choice with the control', async () => {
    host().control.disable();
    await fixture.whenStable();
    expect(el<HTMLInputElement>('kn-test-color-swatch-blue')!.disabled).toBe(true);
    expect(el<HTMLButtonElement>('kn-test-color-other')!.disabled).toBe(true);
  });
});
