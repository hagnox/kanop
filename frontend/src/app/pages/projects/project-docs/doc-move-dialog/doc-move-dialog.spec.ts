// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { DocPageNode } from '../../../../model/doc';
import { SAMPLE_PAGES } from '../testing';
import { DocMoveData, DocMoveDialog } from './doc-move-dialog';

interface DialogInternals {
  parents(): { key: string; depth: number }[];
  positions(): { key: string; rank: number }[];
  position(): string;
  request(): { parentId: number | null; rank: number };
  unchanged(): boolean;
  selectParent(key: string): void;
}

describe('DocMoveDialog', () => {
  let fixture: ComponentFixture<DocMoveDialog>;
  let dialog: DialogInternals;
  const completeWith = vi.fn();
  const page = (id: number) => SAMPLE_PAGES.find((item) => item.id === id)!;

  async function open(moved: DocPageNode) {
    await TestBed.configureTestingModule({
      imports: [
        DocMoveDialog,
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
            $implicit: { complete: vi.fn() },
            data: { pages: SAMPLE_PAGES, page: moved } satisfies DocMoveData,
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DocMoveDialog);
    dialog = fixture.componentInstance as unknown as DialogInternals;
    await fixture.whenStable();
  }

  const submit = () =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-testid="kn-doc-move-submit-button"]',
    )!;

  beforeEach(() => completeWith.mockClear());

  it('offers the top level and every page but the moved one and its sub-pages', async () => {
    await open(page(3));
    expect(dialog.parents().map((option) => [option.key, option.depth])).toEqual([
      ['root', 0],
      ['1', 1],
      ['2', 2],
      ['5', 1],
    ]);
  });

  it('starts on the current place, so nothing is sent until something changes', async () => {
    await open(page(3));
    expect(dialog.position()).toBe('last');
    expect(dialog.unchanged()).toBe(true);
    expect(submit().disabled).toBe(true);
  });

  it('moves under another page at the end by default, or at a chosen place', async () => {
    await open(page(4));
    dialog.selectParent('1');
    expect(dialog.positions().map((option) => [option.key, option.rank])).toEqual([
      ['first', 1],
      ['2', 2],
      ['last', 3],
    ]);
    expect(dialog.request()).toEqual({ parentId: 1, rank: 3 });
    await fixture.whenStable();
    submit().click();
    expect(completeWith).toHaveBeenCalledWith({ parentId: 1, rank: 3 });
  });

  it('moves to the top level', async () => {
    await open(page(2));
    dialog.selectParent('root');
    expect(dialog.request()).toEqual({ parentId: null, rank: 3 });
  });
});
