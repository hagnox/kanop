// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { DocTitleData, DocTitleDialog } from './doc-title-dialog';

describe('DocTitleDialog', () => {
  let fixture: ComponentFixture<DocTitleDialog>;
  const completeWith = vi.fn();
  const el = <T extends HTMLElement>(testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`);

  async function open(title: string) {
    await TestBed.configureTestingModule({
      imports: [
        DocTitleDialog,
        TranslocoTestingModule.forRoot({
          langs: { en: { validation: { required: 'Required' } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideTaiga(),
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: {
            completeWith,
            $implicit: { complete: vi.fn() },
            data: { title, submitKey: 'docs.tree.create' } satisfies DocTitleData,
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DocTitleDialog);
    await fixture.whenStable();
  }

  function type(value: string) {
    const input = el<HTMLInputElement>('kn-doc-title-input')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  beforeEach(() => completeWith.mockClear());

  it('answers the trimmed title', async () => {
    await open('');
    type('  Architecture  ');
    el<HTMLButtonElement>('kn-doc-title-submit-button')!.click();
    expect(completeWith).toHaveBeenCalledWith('Architecture');
  });

  it('refuses a blank title with a message under the field', async () => {
    await open('Guide');
    type('   ');
    el<HTMLButtonElement>('kn-doc-title-submit-button')!.click();
    await fixture.whenStable();
    expect(completeWith).not.toHaveBeenCalled();
    expect(el('kn-doc-title-error')?.textContent).toContain('Required');
  });

  it('starts with the current title and caps its length', async () => {
    await open('Guide');
    const input = el<HTMLInputElement>('kn-doc-title-input')!;
    expect(input.value).toBe('Guide');
    expect(input.getAttribute('maxlength')).toBe('255');
  });
});
