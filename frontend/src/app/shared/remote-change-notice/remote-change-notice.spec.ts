// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { RemoteChangeNotice } from './remote-change-notice';

describe('RemoteChangeNotice', () => {
  let fixture: ComponentFixture<RemoteChangeNotice>;
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        RemoteChangeNotice,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              live: {
                changedBy: 'Changed by {{ user }}.',
                changedElsewhere: 'Changed elsewhere.',
                keepEdits: 'Your edits are kept.',
                reload: 'Reload',
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(RemoteChangeNotice);
    fixture.componentRef.setInput('testId', 'kn-story-detail-remote-change');
  });

  it('names the author and reloads on demand', async () => {
    fixture.componentRef.setInput('change', { actor: 'Alice Doe' });
    const reload = vi.fn();
    fixture.componentInstance.reload.subscribe(reload);
    await fixture.whenStable();
    expect(el('kn-story-detail-remote-change-text')?.textContent).toContain(
      'Changed by Alice Doe.',
    );
    el('kn-story-detail-remote-change-reload')?.click();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('says the item changed elsewhere when the author is unknown', async () => {
    fixture.componentRef.setInput('change', { actor: null });
    await fixture.whenStable();
    expect(el('kn-story-detail-remote-change-text')?.textContent).toContain('Changed elsewhere.');
  });

  it('keeps the explanation for screen readers when it keeps to one line', async () => {
    fixture.componentRef.setInput('change', { actor: 'Alice Doe' });
    fixture.componentRef.setInput('oneLine', true);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.classList).toContain('one-line');
    expect(host.querySelector('[role="status"]')?.textContent).toContain('Your edits are kept.');
  });
});
