// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { DocConflictData, DocConflictDialog } from './doc-conflict-dialog';

describe('DocConflictDialog', () => {
  let fixture: ComponentFixture<DocConflictDialog>;
  const completeWith = vi.fn();
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  async function open(data: DocConflictData) {
    completeWith.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        DocConflictDialog,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              docs: {
                page: {
                  conflict: 'Someone saved version {{version}}.',
                  conflictBy: '{{user}} saved version {{version}}.',
                },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideTaiga(),
        { provide: POLYMORPHEUS_CONTEXT, useValue: { completeWith, data } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DocConflictDialog);
    await fixture.whenStable();
  }

  it('names who saved the page and answers each choice', async () => {
    await open({ actor: 'Alice Doe', currentVersion: 4 });
    expect(el('kn-doc-conflict-content')?.textContent).toContain('Alice Doe saved version 4.');
    for (const choice of ['copy', 'reload', 'overwrite']) {
      el(`kn-doc-conflict-${choice}`)!.click();
      expect(completeWith).toHaveBeenLastCalledWith(choice);
    }
  });

  it('says someone saved it when the author is unknown', async () => {
    await open({ actor: null, currentVersion: 2 });
    expect(el('kn-doc-conflict-content')?.textContent).toContain('Someone saved version 2.');
  });

  it('says that overwriting replaces only the section edited', async () => {
    await open({ actor: null, currentVersion: 2, section: true });
    const choices = el('kn-doc-conflict-choices')?.textContent;
    expect(choices).toContain('docs.page.conflictSectionOverwriteHint');
    expect(choices).not.toContain('docs.page.conflictOverwriteHint');
  });

  it('offers to add a new section anyway, after the section as it is now', async () => {
    await open({ actor: null, currentVersion: 2, insert: true });
    const choices = el('kn-doc-conflict-choices')?.textContent;
    expect(choices).toContain('docs.page.conflictInsertHint');
    expect(choices).toContain('docs.page.conflictInsertCopyHint');
    expect(choices).toContain('docs.page.conflictInsertReloadHint');
    expect(el('kn-doc-conflict-overwrite')?.textContent).toContain('docs.page.conflictInsert');
  });
});
