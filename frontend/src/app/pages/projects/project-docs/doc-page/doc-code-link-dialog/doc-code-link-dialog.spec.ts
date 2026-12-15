// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { of } from 'rxjs';
import { DiscardGuard } from '../../../../../core/discard-guard';
import { DOC_CODE_LINK_MAX_PATHS, DocPageCodeLink } from '../../../../../model/doc';
import { docCodeLink } from '../../testing';
import { DocCodeLinkDialog, pathsProblem } from './doc-code-link-dialog';

const LINK = '/api/v1/projects/5/docs/pages/2/code-link';
const REPOSITORIES = '/api/v1/projects/5/scm/repositories';

function repository(id: number, fullPath: string, type = 'GITHUB') {
  return { id, connectionId: 1, connectionName: 'Forge', type, fullPath, webUrl: null };
}

describe('pathsProblem', () => {
  it('asks for one path at least, at most the server limit, each within its length', () => {
    expect(pathsProblem([])).toBe('required');
    expect(pathsProblem(['src'])).toBeNull();
    expect(
      pathsProblem(Array.from({ length: DOC_CODE_LINK_MAX_PATHS + 1 }, (_, i) => `p${i}`)),
    ).toBe('maxPaths');
    expect(pathsProblem(['a'.repeat(501)])).toBe('maxLength');
  });
});

describe('DocCodeLinkDialog', () => {
  let fixture: ComponentFixture<DocCodeLinkDialog>;
  let http: HttpTestingController;
  const completeWith = vi.fn();
  const confirm = vi.fn((_component: unknown, _options: unknown) => of(true));
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const form = () =>
    (
      fixture.componentInstance as unknown as {
        form: {
          controls: {
            repositoryId: { setValue(id: number): void; markAsDirty(): void };
            paths: { setValue(paths: string[]): void };
          };
        };
      }
    ).form;

  async function create(
    link: DocPageCodeLink,
    repositories = [repository(41, 'acme/kanop')],
    options: Record<string, unknown> = {},
  ) {
    completeWith.mockClear();
    confirm.mockClear();
    TestBed.configureTestingModule({
      imports: [
        DocCodeLinkDialog,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              validation: { required: 'required' },
              errors: { SCM_CHANGED_FILES_UNSUPPORTED: 'unsupported forge' },
              docs: {
                codeLink: { errors: { required: 'add a path', repository: 'choose a repository' } },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiDialogService, useValue: { open: confirm } },
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: {
            completeWith,
            $implicit: { complete: vi.fn() },
            data: { projectId: 5, pageId: 2, link },
            ...options,
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DocCodeLinkDialog);
    fixture.detectChanges();
    http.expectOne(REPOSITORIES).flush(repositories);
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  const save = async () => {
    el('kn-doc-code-link-save-button')!.click();
    await fixture.whenStable();
  };

  it('asks for a repository and a path before saving anything', async () => {
    await create(docCodeLink([], { repositoryId: null, repositoryPath: null, paths: [] }));
    expect(el('kn-doc-code-link-remove-button')).toBeNull();
    await save();
    http.expectNone(LINK);
    expect(el('kn-doc-code-link-repository-error')?.textContent).toContain('choose a repository');
    expect(el('kn-doc-code-link-paths-error')?.textContent).toContain('add a path');
  });

  it('saves the repository and the paths and gives the link back', async () => {
    await create(docCodeLink([], { repositoryId: null, repositoryPath: null, paths: [] }));
    form().controls.repositoryId.setValue(41);
    form().controls.paths.setValue(['src/auth/**', 'docs/signing.md']);
    await save();
    const request = http.expectOne(LINK);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      repositoryId: 41,
      paths: ['src/auth/**', 'docs/signing.md'],
    });
    const saved = docCodeLink([], { paths: ['src/auth/**', 'docs/signing.md'] });
    request.flush(saved);
    expect(completeWith).toHaveBeenCalledWith(saved);
  });

  it('shows a refusal of the repository under it and stays open', async () => {
    await create(docCodeLink());
    await save();
    http
      .expectOne(LINK)
      .flush({ code: 'SCM_CHANGED_FILES_UNSUPPORTED' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(el('kn-doc-code-link-repository-error')?.textContent).toContain('unsupported forge');
    expect(completeWith).not.toHaveBeenCalled();
  });

  it('offers only repositories whose forge lists the changed files', async () => {
    await create(docCodeLink([], { repositoryId: null, repositoryPath: null, paths: [] }), [
      repository(41, 'acme/kanop'),
      repository(42, 'acme/legacy', 'BITBUCKET_CLOUD'),
    ]);
    expect(
      (fixture.componentInstance as unknown as { repositoryIds(): number[] }).repositoryIds(),
    ).toEqual([41]);
    expect(el('kn-doc-code-link-no-repository')).toBeNull();
    const internals = fixture.componentInstance as unknown as {
      repositoryType(id: number): string | null;
    };
    expect(internals.repositoryType(41)).toBe('GITHUB');
    expect(internals.repositoryType(7)).toBeNull();
  });

  it('shows each path as a chip whose hint carries the whole path', async () => {
    await create(docCodeLink([], { paths: ['src/auth/**', 'docs/signing.md'] }));
    const chips = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '[data-testid="kn-doc-code-link-path-chip"]',
    );
    expect(Array.from(chips, (chip) => chip.classList.contains('path'))).toEqual([true, true]);
    expect(chips[0].textContent).toContain('src/auth/**');
  });

  it('says when the project has no repository to link', async () => {
    await create(docCodeLink([], { repositoryId: null, repositoryPath: null, paths: [] }), []);
    expect(el('kn-doc-code-link-no-repository')).not.toBeNull();
  });

  it('asks before closing once a path or the repository changed', async () => {
    const ask = vi.fn(() => of(false));
    const guard = new DiscardGuard(
      { open: ask } as unknown as TuiDialogService,
      { translate: (key: string) => key } as unknown as TranslocoService,
    );
    await create(docCodeLink(), undefined, { closable: guard, dismissible: guard });
    const closes: boolean[] = [];
    guard.subscribe((close) => closes.push(close));
    expect(closes).toEqual([true]);

    form().controls.repositoryId.markAsDirty();
    guard.subscribe((close) => closes.push(close));
    expect(closes).toEqual([true]);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('removes the link once confirmed', async () => {
    await create(docCodeLink());
    el('kn-doc-code-link-remove-button')!.click();
    await fixture.whenStable();
    expect(confirm).toHaveBeenCalledTimes(1);
    const request = http.expectOne(LINK);
    expect(request.request.method).toBe('DELETE');
    request.flush(null, { status: 204, statusText: 'No Content' });
    expect(completeWith).toHaveBeenCalledWith(null);
  });
});
