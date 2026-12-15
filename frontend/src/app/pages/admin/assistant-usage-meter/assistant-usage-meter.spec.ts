// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { byTestId } from '../../../core/admin/testing';
import { AssistantUsageMeter } from './assistant-usage-meter';

describe('AssistantUsageMeter', () => {
  let fixture: ComponentFixture<AssistantUsageMeter>;
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);

  const show = async (used: number, cap: number | null) => {
    fixture = TestBed.createComponent(AssistantUsageMeter);
    fixture.componentRef.setInput('usage', {
      used,
      periodStart: '2026-12-01T00:00:00Z',
      resetsAt: '2027-01-01T00:00:00Z',
    });
    fixture.componentRef.setInput('cap', cap);
    fixture.componentRef.setInput('unit', 'REQUESTS');
    fixture.componentRef.setInput('period', 'MONTH');
    await fixture.whenStable();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        AssistantUsageMeter,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
  });

  it('without a cap shows the count and no bar', async () => {
    await show(12, null);
    expect(el('kn-assistant-usage-label')?.textContent).toContain(
      'admin.assistant.usage.usedNoCap',
    );
    expect(el('kn-assistant-usage-bar')).toBeNull();
    expect(el('kn-assistant-usage-resets')).toBeTruthy();
  });

  it('with a cap shows the bar and its level', async () => {
    await show(40, 100);
    const bar = el('kn-assistant-usage-bar') as HTMLProgressElement;
    expect(bar.value).toBe(40);
    expect(bar.max).toBe(100);
    expect(el('kn-assistant-usage-meter')?.dataset['level']).toBe('normal');

    await show(85, 100);
    expect(el('kn-assistant-usage-meter')?.dataset['level']).toBe('warning');

    await show(100, 100);
    expect(el('kn-assistant-usage-meter')?.dataset['level']).toBe('negative');
  });
});
