// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { ReportTabs } from './report-tabs';

describe('ReportTabs', () => {
  let fixture: ComponentFixture<ReportTabs>;

  const query = (testid: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ReportTabs,
        TranslocoTestingModule.forRoot({
          langs: { en: { 'reports.tabs.one': 'One', 'reports.tabs.two': 'Two' } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(ReportTabs);
    fixture.componentRef.setInput('tabs', ['one', 'two']);
    fixture.componentRef.setInput('active', 'one');
    fixture.componentRef.setInput('labelPrefix', 'reports.tabs.');
    fixture.componentRef.setInput('label', 'Charts');
    fixture.componentRef.setInput('testid', 'kn-test');
    await fixture.whenStable();
  });

  it('names its tabs and tells which one is chosen', async () => {
    expect(query('kn-test-tabs')?.getAttribute('aria-label')).toBe('Charts');
    expect(query('kn-test-tab-two')?.textContent?.trim()).toBe('Two');
    expect(query('kn-test-tab-one')?.getAttribute('aria-pressed')).toBe('true');
    expect(query('kn-test-tab-two')?.getAttribute('aria-pressed')).toBe('false');
    fixture.componentRef.setInput('active', 'two');
    await fixture.whenStable();
    expect(query('kn-test-tab-one')?.getAttribute('aria-pressed')).toBe('false');
    expect(query('kn-test-tab-two')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('fades the edge of a row of tabs wider than the screen', () => {
    expect((fixture.nativeElement as HTMLElement).hasAttribute('tuiFade')).toBe(true);
  });

  it('reports the index of the tab picked', async () => {
    const picked: number[] = [];
    fixture.componentInstance.selected.subscribe((index) => picked.push(index));
    query('kn-test-tab-two')?.click();
    await fixture.whenStable();
    expect(picked).toEqual([1]);
  });
});
