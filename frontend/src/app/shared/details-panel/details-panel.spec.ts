// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { DetailsPanel } from './details-panel';

describe('DetailsPanel', () => {
  let fixture: ComponentFixture<DetailsPanel>;
  let panel: DetailsPanel;
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      `[data-testid="${testId}"]`,
    )!;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        DetailsPanel,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(DetailsPanel);
    panel = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('disables previous and next when there is no neighbour', () => {
    expect(el('kn-details-panel-previous-button').disabled).toBe(true);
    expect(el('kn-details-panel-next-button').disabled).toBe(true);
  });

  it('emits navigation, focus and close from the header buttons', async () => {
    fixture.componentRef.setInput('hasPrevious', true);
    fixture.componentRef.setInput('hasNext', true);
    await fixture.whenStable();
    const events: string[] = [];
    panel.previous.subscribe(() => events.push('previous'));
    panel.next.subscribe(() => events.push('next'));
    panel.closed.subscribe(() => events.push('closed'));

    el('kn-details-panel-previous-button').click();
    el('kn-details-panel-next-button').click();
    el('kn-details-panel-focus-button').click();
    el('kn-details-panel-close-button').click();

    expect(events).toEqual(['previous', 'next', 'closed']);
    expect(panel.focus()).toBe(true);
  });

  it('takes the focus without scrolling the window', async () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    const other = TestBed.createComponent(DetailsPanel);
    await other.whenStable();
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    focus.mockRestore();
  });

  it('navigates with the arrow keys outside text fields', async () => {
    fixture.componentRef.setInput('hasNext', true);
    await fixture.whenStable();
    let next = 0;
    panel.next.subscribe(() => next++);
    const bar = el('kn-details-panel-bar');

    bar.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    bar.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));

    expect(next).toBe(1);
  });
});
