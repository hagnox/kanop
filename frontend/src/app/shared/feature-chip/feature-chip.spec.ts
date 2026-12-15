// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { provideTaiga } from '@taiga-ui/core';
import { FeatureChip } from './feature-chip';

describe('FeatureChip', () => {
  async function render(name: string, color: string) {
    await TestBed.configureTestingModule({
      imports: [FeatureChip],
      providers: [provideTaiga()],
    }).compileComponents();
    const fixture = TestBed.createComponent(FeatureChip);
    fixture.componentRef.setInput('name', name);
    fixture.componentRef.setInput('color', color);
    await fixture.whenStable();
    return (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="kn-feature-chip"]',
    ) as HTMLElement;
  }

  it('shows the feature name on its colour with the more readable text colour', async () => {
    const chip = await render('Authentication', '#3b82f6');
    expect(chip.textContent?.trim()).toBe('Authentication');
    expect(chip.style.background).toBe('rgb(59, 130, 246)');
    expect(chip.style.color).toBe('rgb(0, 0, 0)');
  });

  it('carries the features icon, which no tag has', async () => {
    const chip = await render('Authentication', '#3b82f6');
    expect(chip.getAttribute('data-icon-start')).toBe('tui');
  });

  it('keeps a long name on one line with a hint when cut', async () => {
    const chip = await render('N'.repeat(80), '#7a1f1f');
    const name = chip.querySelector('.name') as HTMLElement;
    expect(name.hasAttribute('tuihintoverflow')).toBe(true);
    expect(chip.style.color).toBe('rgb(255, 255, 255)');
  });
});
