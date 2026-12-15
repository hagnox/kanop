// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { DocDraftsDialog } from './doc-drafts-dialog';

describe('DocDraftsDialog', () => {
  let fixture: ComponentFixture<DocDraftsDialog>;
  const completeWith = vi.fn();
  const complete = vi.fn();
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    completeWith.mockClear();
    complete.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        DocDraftsDialog,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTaiga(),
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: {
            completeWith,
            $implicit: { complete },
            data: { sections: ['Setup', 'Introduction'] },
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DocDraftsDialog);
    await fixture.whenStable();
  });

  it('lists the sections with unsaved changes', () => {
    const items = [...el('kn-doc-drafts-sections')!.querySelectorAll('li')];
    expect(items.map((item) => item.textContent?.trim())).toEqual(['Setup', 'Introduction']);
  });

  it('saves them all, drops them all or stays', () => {
    el('kn-doc-drafts-save')!.click();
    expect(completeWith).toHaveBeenLastCalledWith('save');
    el('kn-doc-drafts-discard')!.click();
    expect(completeWith).toHaveBeenLastCalledWith('discard');
    el('kn-doc-drafts-stay')!.click();
    expect(complete).toHaveBeenCalled();
    expect(completeWith).toHaveBeenCalledTimes(2);
  });
});
