// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TabCount } from './tab-count';

describe('TabCount', () => {
  let fixture: ComponentFixture<TabCount>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        TabCount,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              details: { counts: { pagesOne: '{{count}} page', pagesOther: '{{count}} pages' } },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(TabCount);
    fixture.componentRef.setInput('tab', 'docs');
  });

  async function render(count: number): Promise<HTMLElement> {
    fixture.componentRef.setInput('count', count);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the number in a badge hidden from screen readers, and reads it in words', async () => {
    const host = await render(3);
    const badge = host.querySelector('[tuiBadge]');
    expect(badge?.textContent?.trim()).toBe('3');
    expect(badge?.getAttribute('aria-hidden')).toBe('true');
    expect(host.querySelector('.kn-visually-hidden')?.textContent).toBe('3 pages');
  });

  it('uses the singular for one item', async () => {
    const host = await render(1);
    expect(host.querySelector('.kn-visually-hidden')?.textContent).toBe('1 page');
  });
});
