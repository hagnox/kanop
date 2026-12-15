// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { Observable, of, throwError } from 'rxjs';
import {
  MERMAID_INVALID,
  MERMAID_TIMEOUT,
  MermaidRenderer,
} from '../../../../../core/docs/mermaid-renderer';
import { DocMermaidDialog } from './doc-mermaid-dialog';

describe('DocMermaidDialog', () => {
  let fixture: ComponentFixture<DocMermaidDialog>;
  const completeWith = vi.fn();
  const save = vi.fn((_source: string): Observable<unknown> => of({}));
  const render = vi.fn((source: string) =>
    Promise.resolve(
      source.startsWith('graph')
        ? 'blob:drawn'
        : source.startsWith('slow')
          ? MERMAID_TIMEOUT
          : MERMAID_INVALID,
    ),
  );
  const el = <T extends HTMLElement = HTMLElement>(testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`);
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  let confirm = true;
  const dialogs = { open: vi.fn(() => of(confirm)) };

  beforeEach(async () => {
    completeWith.mockClear();
    save.mockClear();
    dialogs.open.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        DocMermaidDialog,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTaiga(),
        provideRouter([]),
        { provide: MermaidRenderer, useValue: { render } },
        { provide: TuiDialogService, useValue: dialogs },
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: { completeWith, data: { source: 'graph TD\nA-->B', save } },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DocMermaidDialog);
    await settle();
  });

  async function settle() {
    await fixture.whenStable();
    await pause(200);
    await fixture.whenStable();
  }

  async function type(source: string) {
    const textarea = el<HTMLTextAreaElement>('kn-doc-mermaid-source')!;
    textarea.value = source;
    textarea.dispatchEvent(new Event('input'));
    await settle();
  }

  it('previews the source as it is typed, keeping the last drawing under a notice on an error', async () => {
    const textarea = el<HTMLTextAreaElement>('kn-doc-mermaid-source')!;
    expect(textarea.value).toBe('graph TD\nA-->B');
    expect(textarea.selectionStart).toBe(0);
    const image = () => el('kn-doc-mermaid-preview')!.querySelector('img');
    expect(image()?.getAttribute('src')).toBe('blob:drawn');
    expect(el('kn-doc-mermaid-invalid')).toBeNull();

    await type('nonsense');
    expect(render).toHaveBeenLastCalledWith('nonsense', 'light');
    expect(el('kn-doc-mermaid-invalid')?.textContent).toContain('docs.mermaid.invalid');
    expect(image()?.getAttribute('src')).toBe('blob:drawn');

    await type('slow');
    expect(el('kn-doc-mermaid-invalid')?.textContent).toContain('docs.mermaid.slow');
    expect(image()?.getAttribute('src')).toBe('blob:drawn');

    await type('graph LR');
    expect(el('kn-doc-mermaid-invalid')).toBeNull();
  });

  it('asks before dropping changed text on Cancel', async () => {
    await type('graph LR');
    confirm = false;
    el('kn-doc-mermaid-cancel')!.click();
    expect(dialogs.open).toHaveBeenCalledOnce();
    expect(completeWith).not.toHaveBeenCalled();
    confirm = true;
    el('kn-doc-mermaid-cancel')!.click();
    expect(completeWith).toHaveBeenCalledWith(false);
  });

  it('saves the edited source and closes, or closes at once when nothing changed', async () => {
    el('kn-doc-mermaid-save')!.click();
    expect(save).not.toHaveBeenCalled();
    expect(completeWith).toHaveBeenCalledWith(false);

    await type('graph LR\nA-->C');
    el('kn-doc-mermaid-save')!.click();
    expect(save).toHaveBeenCalledWith('graph LR\nA-->C');
    expect(completeWith).toHaveBeenLastCalledWith(true);
  });

  it('keeps the text and says why when the save fails', async () => {
    save.mockReturnValueOnce(
      throwError(
        () => new HttpErrorResponse({ status: 409, error: { code: 'DOC_PAGE_CONFLICT' } }),
      ),
    );
    await type('graph LR');
    el('kn-doc-mermaid-save')!.click();
    await settle();
    expect(completeWith).not.toHaveBeenCalled();
    expect(el('kn-doc-mermaid-failure')?.textContent).toContain('docs.mermaid.conflict');
    expect(el<HTMLTextAreaElement>('kn-doc-mermaid-source')!.value).toBe('graph LR');
  });
});
